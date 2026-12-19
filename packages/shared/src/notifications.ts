import { z } from "zod";

/** Only what's aimed at the person: the chat's unread badge is for everything else that's said there. */
export const NOTIFICATION_TYPES = ["mention", "assigned", "completed", "reopened", "due_changed"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** The newest ones are listed, up to this many. */
export const NOTIFICATIONS_LIMIT = 50;

export interface NotificationItem {
  id: string;
  type: NotificationType;
  /** Who did it. Null when the account was deleted. */
  actor: { id: string; name: string; image: string | null } | null;
  /** For mentions. `text` is the beginning of it, with the names of those mentioned. */
  message: { seq: number; text: string; issue: { id: string; number: number; title: string } | null } | null;
  /** For everything else, as the task is now. */
  task: { id: string; title: string; dueDate: string | null } | null;
  createdAt: string;
  readAt: string | null;
}

/** All of them without an id. */
export const readNotificationsSchema = z.object({ id: z.string().optional() });
