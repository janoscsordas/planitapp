import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { NOTIFICATIONS_LIMIT, readNotificationsSchema, splitMentions, type Message, type NotificationItem } from "@planit/shared";
import { db } from "../db";
import { issue, message, notification, task, user } from "../db/schema";
import { createOrgRouter } from "../lib/hono";
import { announce } from "../lib/notifications";
import { requireOrg } from "../middleware/auth";

const EXCERPT_LENGTH = 200;

const excerpt = (message: Pick<Message, "body" | "mentions">) =>
  splitMentions(message)
    .map((part) => (typeof part === "string" ? part : (part.type === "user" ? "@" : "#") + part.label))
    .join("")
    .slice(0, EXCERPT_LENGTH);

export const notificationRoutes = createOrgRouter()
  .use(requireOrg)

  /** Newest first. `unread` also counts those that don't fit in the list. */
  .get("/", async (c) => {
    const own = eq(notification.memberId, c.var.memberId);
    const [rows, unread] = await Promise.all([
      db
        .select({
          notification,
          actor: { id: user.id, name: user.name, image: user.image },
          message: { seq: message.seq, body: message.body, mentions: message.mentions },
          issue: { id: issue.id, number: issue.number, title: issue.title },
          task: { id: task.id, title: task.title, dueDate: task.dueDate },
        })
        .from(notification)
        .leftJoin(user, eq(user.id, notification.actorId))
        .leftJoin(message, eq(message.id, notification.messageId))
        .leftJoin(issue, eq(issue.id, message.issueId))
        .leftJoin(task, eq(task.id, notification.taskId))
        .where(own)
        .orderBy(desc(notification.createdAt), desc(notification.id))
        .limit(NOTIFICATIONS_LIMIT),
      db.$count(notification, and(own, isNull(notification.readAt))),
    ]);
    const notifications = rows.map(
      ({ notification: { id, type, createdAt, readAt }, actor, message, issue, task }): NotificationItem => ({
        id,
        type,
        actor,
        message: message && { seq: message.seq, text: excerpt(message), issue },
        task,
        createdAt: createdAt.toISOString(),
        readAt: readAt?.toISOString() ?? null,
      }),
    );
    return c.json({ notifications, unread });
  })

  .put("/read", zValidator("json", readNotificationsSchema), async (c) => {
    const { id } = c.req.valid("json");
    const { memberId } = c.var;
    const read = await db
      .update(notification)
      .set({ readAt: new Date() })
      .where(and(eq(notification.memberId, memberId), isNull(notification.readAt), id ? eq(notification.id, id) : undefined))
      .returning({ id: notification.id });
    if (read.length > 0) announce([memberId]); // their other tabs
    return c.json({ ok: true }, 200);
  })

  /** Clears those already read. Registered before `/:id`, which would otherwise take it. */
  .delete("/read", async (c) => {
    const { memberId } = c.var;
    const deleted = await db
      .delete(notification)
      .where(and(eq(notification.memberId, memberId), isNotNull(notification.readAt)))
      .returning({ id: notification.id });
    if (deleted.length > 0) announce([memberId]);
    return c.json({ ok: true }, 200);
  })

  /** Dismisses one, read or not. */
  .delete("/:id", async (c) => {
    const { memberId } = c.var;
    const deleted = await db
      .delete(notification)
      .where(and(eq(notification.memberId, memberId), eq(notification.id, c.req.param("id"))))
      .returning({ id: notification.id });
    if (deleted.length > 0) announce([memberId]);
    return c.json({ ok: true }, 200);
  });
