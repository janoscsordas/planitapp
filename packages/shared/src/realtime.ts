import type { Task } from "./tasks";

/** Server-to-client messages on /api/ws. Clients never send anything: all writes go through the HTTP API. */
export type RealtimeEvent =
  | { type: "task.saved"; task: Task }
  | { type: "task.deleted"; id: string }
  /** Several tasks changed at once: refetch the list. */
  | { type: "tasks.changed" }
  /** Members, invitations or the organization itself changed: refetch it. */
  | { type: "organization.changed" }
  | { type: "invite-links.changed" };

/** Close code for a socket whose user signed out or lost access to the organization. */
export const REALTIME_REVOKED = 4001;
