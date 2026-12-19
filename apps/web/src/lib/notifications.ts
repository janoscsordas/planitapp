import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { NotificationItem } from "@planit/shared";
import { api, inOrg, unwrap } from "./api";
import { errorMessage } from "./utils";

interface Inbox {
  /** Newest first. */
  notifications: NotificationItem[];
  /** Including those that don't fit in the list. */
  unread: number;
}

export const notificationsQuery = (organizationId: string) =>
  queryOptions({
    queryKey: ["notifications", organizationId],
    queryFn: (): Promise<Inbox> => unwrap(api.notifications.$get({}, inOrg(organizationId))),
    staleTime: 60_000, // kept current by the WebSocket (lib/realtime.ts)
  });

/** Marks one as read, or all of them without an id. */
export function useReadNotifications(organizationId: string) {
  const queryClient = useQueryClient();
  const { queryKey } = notificationsQuery(organizationId);
  return useMutation({
    mutationFn: (id: string | undefined) => unwrap(api.notifications.read.$put({ json: { id } }, inOrg(organizationId))),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey });
      const readAt = new Date().toISOString();
      queryClient.setQueryData(queryKey, (inbox) => {
        if (!inbox) return inbox;
        const wasUnread = inbox.notifications.some((n) => n.id === id && !n.readAt);
        return {
          notifications: inbox.notifications.map((n) => (n.readAt || (id && n.id !== id) ? n : { ...n, readAt })),
          unread: id ? inbox.unread - Number(wasUnread) : 0,
        };
      });
    },
    onError: (error) => toast.error(errorMessage(error, "Nem sikerült olvasottnak jelölni")),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}

/** Deletes one, or all those already read without an id. */
export function useDeleteNotifications(organizationId: string) {
  const queryClient = useQueryClient();
  const { queryKey } = notificationsQuery(organizationId);
  return useMutation({
    mutationFn: (id: string | undefined) =>
      unwrap(
        id
          ? api.notifications[":id"].$delete({ param: { id } }, inOrg(organizationId))
          : api.notifications.read.$delete({}, inOrg(organizationId)),
      ),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (inbox) => {
        if (!inbox) return inbox;
        const removed = (n: NotificationItem) => (id ? n.id === id : !!n.readAt);
        return {
          notifications: inbox.notifications.filter((n) => !removed(n)),
          unread: inbox.unread - inbox.notifications.filter((n) => removed(n) && !n.readAt).length,
        };
      });
    },
    onError: (error) => toast.error(errorMessage(error, "Nem sikerült törölni")),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}
