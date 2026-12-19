import { NOTIFICATION_TYPES } from "@planit/shared";
import { isNull } from "drizzle-orm";
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { member, user } from "./auth";
import { message } from "./messages";
import { task } from "./tasks";

/** Belongs to the membership, so each project has its own, and they go away with whoever leaves. */
export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    memberId: text("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    type: text("type", { enum: NOTIFICATION_TYPES }).notNull(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    /** What it's about: one of these two. */
    messageId: text("message_id").references(() => message.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => task.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (t) => [
    index("notification_member_id_created_at_idx").on(t.memberId, t.createdAt),
    index("notification_message_id_idx").on(t.messageId),
    index("notification_task_id_idx").on(t.taskId),
    // For the unread count in the bell, which every page shows.
    index("notification_member_id_unread_idx").on(t.memberId).where(isNull(t.readAt)),
    // Deleting an account sets this to null in every notification they caused.
    index("notification_actor_id_idx").on(t.actorId),
  ],
);
