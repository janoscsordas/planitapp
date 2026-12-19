import { ISSUE_STATUSES } from "@planit/shared";
import { index, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { organization, user } from "./auth";
import { task } from "./tasks";

/** A hibajegy. Its thread is made of messages (see message.issueId). */
export const issue = pgTable(
  "issue",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Counts up from 1 in each organization. */
    number: integer("number").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    labels: text("labels").array().notNull().default([]),
    status: text("status", { enum: ISSUE_STATUSES }).notNull().default("open"),
    taskId: text("task_id").references(() => task.id, { onDelete: "set null" }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    closedBy: text("closed_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    unique("issue_organization_id_number_unique").on(t.organizationId, t.number),
    index("issue_organization_id_status_number_idx").on(t.organizationId, t.status, t.number),
    index("issue_task_id_idx").on(t.taskId),
  ],
);
