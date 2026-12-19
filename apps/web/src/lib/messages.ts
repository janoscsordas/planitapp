import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useMutationState,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { Mention, Message, Reaction } from "@planit/shared";
import { api, inOrg, unwrap } from "./api";
import { errorMessage } from "./utils";

interface Page {
  messages: Message[];
  next: number | null;
}
/** The newest page comes first, but the messages inside a page are in order. */
type Pages = InfiniteData<Page, number | undefined>;

/** The hibajegy whose thread it is, or null for the chat room. */
export type Room = string | null;

/** Without a room, that of all of them. */
const messagesKey = (organizationId: string, room?: Room) =>
  room === undefined ? ["messages", organizationId] : ["messages", organizationId, room ?? "chat"];

/** Both are kept current by the WebSocket (lib/realtime.ts). */
export const messagesQuery = (organizationId: string, room: Room = null) =>
  infiniteQueryOptions({
    queryKey: messagesKey(organizationId, room),
    queryFn: ({ pageParam }): Promise<Page> =>
      unwrap(
        api.messages.$get(
          { query: { ...(pageParam ? { before: String(pageParam) } : {}), ...(room ? { issueId: room } : {}) } },
          inOrg(organizationId),
        ),
      ),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.next,
    staleTime: 60_000,
  });

export const unreadQuery = (organizationId: string) =>
  queryOptions({
    queryKey: ["unread", organizationId],
    queryFn: async () => (await unwrap(api.messages.unread.$get({}, inOrg(organizationId)))).unread,
    staleTime: 60_000,
    refetchOnWindowFocus: "always", // may have been read in another tab or on another device
  });

/** In one room, or in all of them when it isn't known which one the message is in. */
function updatePages(
  queryClient: QueryClient,
  organizationId: string,
  update: (messages: Message[], isNewest: boolean) => Message[],
  room?: Room,
) {
  const queryKey = messagesKey(organizationId, room);
  queryClient.setQueriesData<Pages>(
    { queryKey },
    (data) => data && { ...data, pages: data.pages.map((page, i) => ({ ...page, messages: update(page.messages, i === 0) })) },
  );
  // A request that's already under way would overwrite this: start it over.
  if (queryClient.isFetching({ queryKey }) > 0) void queryClient.invalidateQueries({ queryKey });
}

/** Sending is confirmed both by the response and over the WebSocket, in any order. */
export function addMessage(queryClient: QueryClient, organizationId: string, message: Message) {
  updatePages(queryClient, organizationId, (messages, isNewest) =>
    isNewest && !messages.some((m) => m.id === message.id) ? [...messages, message].sort((a, b) => a.seq - b.seq) : messages,
    message.issueId,
  );
}

export function replaceMessage(queryClient: QueryClient, organizationId: string, message: Message) {
  updatePages(queryClient, organizationId, (messages) =>
    messages.map((m) =>
      m.id === message.id && (m.editedAt ?? "") <= (message.editedAt ?? "")
        ? { ...message, reactions: m.reactions } // those have events of their own, which may have come since
        : m,
    ),
  );
}

/** Null takes back their reaction. */
export function putReaction(
  queryClient: QueryClient,
  organizationId: string,
  { id, user, emoji }: { id: string; user: Reaction["user"]; emoji: string | null },
) {
  updatePages(queryClient, organizationId, (messages) =>
    messages.map((m) => {
      if (m.id !== id) return m;
      const others = m.reactions.filter((r) => r.user.id !== user.id);
      return { ...m, reactions: emoji ? [...others, { user, emoji }] : others };
    }),
  );
}

export function dropMessage(queryClient: QueryClient, organizationId: string, id: string) {
  updatePages(queryClient, organizationId, (messages) => messages.filter((m) => m.id !== id));
}

/** What a message is made of before the server has seen it. */
export interface Draft {
  id: string;
  body: string;
  mentions: Mention[];
  createdAt: string;
}

const sendKey = (organizationId: string, room: Room) => ["send-message", organizationId, room ?? "chat"];

/** `room` is where `send` sends to. The others work in any. */
export function useMessageMutations(organizationId: string, room: Room = null) {
  const queryClient = useQueryClient();
  const org = inOrg(organizationId);

  return {
    send: useMutation({
      mutationKey: sendKey(organizationId, room),
      scope: { id: `send-message-${organizationId}-${room ?? "chat"}` }, // one at a time, to keep their order
      mutationFn: async ({ id, body }: Draft) =>
        (await unwrap(api.messages.$post({ json: { id, body, ...(room ? { issueId: room } : {}) } }, org))).message,
      onSuccess: (message) => addMessage(queryClient, organizationId, message),
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült elküldeni az üzenetet")),
    }),

    edit: useMutation({
      mutationFn: async ({ id, body }: { id: string; body: string }) =>
        (await unwrap(api.messages[":id"].$patch({ param: { id }, json: { body } }, org))).message,
      onSuccess: (message) => replaceMessage(queryClient, organizationId, message),
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült módosítani az üzenetet")),
    }),

    react: useMutation({
      scope: { id: `react-${organizationId}` }, // one at a time, so the last one wins
      mutationFn: ({ id, emoji }: { id: string; user: Reaction["user"]; emoji: string | null }) =>
        emoji
          ? unwrap(api.messages[":id"].reaction.$put({ param: { id }, json: { emoji } }, org))
          : unwrap(api.messages[":id"].reaction.$delete({ param: { id } }, org)),
      onMutate: (reaction) => putReaction(queryClient, organizationId, reaction),
      onSuccess: (_, reaction) => putReaction(queryClient, organizationId, reaction),
      onError: (error) => {
        toast.error(errorMessage(error, "Nem sikerült menteni a reakciót"));
        void queryClient.invalidateQueries({ queryKey: messagesKey(organizationId) });
      },
    }),

    remove: useMutation({
      mutationFn: (id: string) => unwrap(api.messages[":id"].$delete({ param: { id } }, org)),
      onSuccess: (_, id) => dropMessage(queryClient, organizationId, id),
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült törölni az üzenetet")),
    }),
  };
}

/** Messages on their way to the server. */
export function useSendingMessages(organizationId: string, room: Room = null): Draft[] {
  return useMutationState({
    filters: { mutationKey: sendKey(organizationId, room), status: "pending" },
    select: (mutation) => mutation.state.variables as Draft,
  });
}

export async function markRead(queryClient: QueryClient, organizationId: string, seq: number) {
  queryClient.setQueryData(unreadQuery(organizationId).queryKey, 0);
  // Not worth an error message: the count is right again after the next one.
  await unwrap(api.messages.read.$put({ json: { seq } }, inOrg(organizationId))).catch(() => {});
}
