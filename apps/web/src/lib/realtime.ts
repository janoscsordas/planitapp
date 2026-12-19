import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { REALTIME_REVOKED, type RealtimeEvent } from "@planit/shared";
import { dropIssue, putIssue, refetchIssues } from "./issues";
import { addMessage, dropMessage, putReaction, replaceMessage, unreadQuery } from "./messages";
import { sessionQuery } from "./session";
import { dropTask, putTask } from "./tasks";

const MAX_RETRY_MS = 30_000;

/**
 * Keeps the query cache in sync with what other people do in the organization.
 * Returns whether the connection was lost (and is being retried).
 */
export function useRealtime(organizationId: string): { offline: boolean } {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let socket: WebSocket | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let connectedBefore = false;
    let stopped = false;

    const refetch = (key: string) => queryClient.invalidateQueries({ queryKey: [key, organizationId] });

    function onEvent(event: RealtimeEvent) {
      switch (event.type) {
        case "task.saved":
          return putTask(queryClient, organizationId, event.task, { insert: true });
        case "task.deleted":
          dropTask(queryClient, organizationId, event.id);
          void refetchIssues(queryClient, organizationId); // those about it lost their task
          return void refetch("notifications");
        case "tasks.changed":
          return void refetch("tasks");
        case "issue.saved":
          return putIssue(queryClient, organizationId, event.issue);
        case "issue.deleted":
          dropIssue(queryClient, organizationId, event.id);
          return void refetch("notifications"); // those about its messages are gone, too
        case "message.created": {
          const isOwn = event.message.author?.id === queryClient.getQueryData(sessionQuery.queryKey)?.user.id;
          addMessage(queryClient, organizationId, event.message);
          // The chat page sets it back when it has shown the message.
          if (!isOwn && !event.message.issueId) queryClient.setQueryData(unreadQuery(organizationId).queryKey, (unread) => unread !== undefined ? unread + 1 : unread);
          return;
        }
        case "message.edited":
          return replaceMessage(queryClient, organizationId, event.message);
        case "message.reacted":
          return putReaction(queryClient, organizationId, event);
        case "message.deleted":
          dropMessage(queryClient, organizationId, event.id);
          void refetch("notifications"); // those about it are gone, too
          return void refetch("unread");
        case "notifications.changed":
          return void refetch("notifications");
        case "organization.changed":
          void refetch("organization");
          // It may have been renamed or got a new slug, which the route guard and the switcher take from this list.
          return void queryClient.invalidateQueries({ queryKey: ["organizations"] });
        case "invite-links.changed":
          return void refetch("invite-links");
      }
    }

    function connect() {
      const url = new URL("/api/ws", window.location.origin);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("organizationId", organizationId);
      const ws = new WebSocket(url);
      socket = ws;

      ws.onopen = () => {
        failures = 0;
        setOffline(false);
        // Catch up on whatever happened while we weren't connected.
        void refetch("tasks");
        void refetch("issues");
        void refetch("messages");
        void refetch("unread");
        void refetch("notifications");
        if (connectedBefore) {
          void refetch("organization");
          void refetch("invite-links");
          void queryClient.invalidateQueries({ queryKey: ["organizations"] });
        }
        connectedBefore = true;
      };
      ws.onmessage = (message) => onEvent(JSON.parse(message.data as string) as RealtimeEvent);
      ws.onclose = ({ code }) => {
        if (stopped || socket !== ws) return;
        if (code === REALTIME_REVOKED) {
          // Signed out or removed: the route guards decide where to go.
          queryClient.clear();
          void router.invalidate();
          return;
        }
        setOffline(true);
        // Exponential backoff with jitter, so a server restart doesn't bring everyone back at the same instant.
        const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** failures++) * (0.5 + Math.random() / 2);
        retryTimer = setTimeout(connect, delay);
      };
    }

    function reconnectNow() {
      if (socket && socket.readyState !== WebSocket.CLOSED) return;
      clearTimeout(retryTimer);
      connect();
    }

    // Deferred, so StrictMode's immediate unmount doesn't open and kill a connection.
    retryTimer = setTimeout(connect, 0);
    window.addEventListener("online", reconnectNow);

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      window.removeEventListener("online", reconnectNow);
      socket?.close();
      setOffline(false);
    };
  }, [organizationId, queryClient, router]);

  return { offline };
}
