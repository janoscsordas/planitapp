import type { Message, Reaction } from "./messages";
import type { Task } from "./tasks";

/** Server-to-client messages on /api/ws. Clients never send anything: all writes go through the HTTP API. */
export type RealtimeEvent =
  | { type: "task.saved"; task: Task }
  | { type: "task.deleted"; id: string }
  /** Several tasks changed at once: refetch the list. */
  | { type: "tasks.changed" }
  | { type: "message.created"; message: Message }
  | { type: "message.edited"; message: Message }
  | { type: "message.deleted"; id: string }
  /** Somebody reacted, changed their reaction or took it back (null). */
  | { type: "message.reacted"; id: string; user: Reaction["user"]; emoji: string | null }
  /** Only sent to whose they are. */
  | { type: "notifications.changed" }
  /** Members, invitations or the organization itself changed: refetch it. */
  | { type: "organization.changed" }
  | { type: "invite-links.changed" };

/** Close code for a socket whose user signed out or lost access to the organization. */
export const REALTIME_REVOKED = 4001;
