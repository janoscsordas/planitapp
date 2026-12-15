import type { Mention } from "@planit/shared";
import { bigint, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { member, organization, user } from "./auth";

/** The project's chat room. */
export const message = pgTable(
  "message",
  {
    id: text("id").primaryKey(), // chosen by the client
    /** For ordering, paging and telling what's been read. */
    seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    mentions: jsonb("mentions").$type<Mention[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [index("message_organization_id_seq_idx").on(t.organizationId, t.seq)],
);

/** How far each member has read. No row until they first open the chat. */
export const messageRead = pgTable("message_read", {
  memberId: text("member_id")
    .primaryKey()
    .references(() => member.id, { onDelete: "cascade" }),
  seq: bigint("seq", { mode: "number" }).notNull(),
});
