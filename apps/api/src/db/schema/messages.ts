import type { Mention } from "@planit/shared";
import { bigint, index, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { member, organization, user } from "./auth";
import { issue } from "./issues";

/** The project's chat room, and the threads of its hibajegyek. */
export const message = pgTable(
  "message",
  {
    id: text("id").primaryKey(), // chosen by the client
    /** For ordering, paging and telling what's been read. */
    seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Null in the chat room. */
    issueId: text("issue_id").references(() => issue.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    mentions: jsonb("mentions").$type<Mention[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [index("message_organization_id_seq_idx").on(t.organizationId, t.seq), index("message_issue_id_seq_idx").on(t.issueId, t.seq)],
);

/** One per person on each message. */
export const messageReaction = pgTable(
  "message_reaction",
  {
    messageId: text("message_id")
      .notNull()
      .references(() => message.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.messageId, t.userId] })],
);

/** How far each member has read. No row until they first open the chat. */
export const messageRead = pgTable("message_read", {
  memberId: text("member_id")
    .primaryKey()
    .references(() => member.id, { onDelete: "cascade" }),
  seq: bigint("seq", { mode: "number" }).notNull(),
});
