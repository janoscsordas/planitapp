import { zValidator } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";
import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import {
  MESSAGES_PAGE_SIZE,
  editMessageSchema,
  listMessagesSchema,
  mentionedIds,
  reactSchema,
  readMessagesSchema,
  sendMessageSchema,
  type Mention,
  type Message,
  type Reaction,
} from "@planit/shared";
import { db } from "../db";
import { issue, member, message, messageReaction, messageRead, notification, task, user } from "../db/schema";
import { createOrgRouter } from "../lib/hono";
import { announce, notifyMentioned } from "../lib/notifications";
import { requireOrg } from "../middleware/auth";
import { publish } from "../realtime/hub";
import { publishIssue } from "./issues";

const notFound = () => new HTTPException(404, { message: "Ez az üzenet már nem létezik" });

const toMessage = (
  { organizationId: _, authorId: __, ...row }: typeof message.$inferSelect,
  author: Message["author"],
  reactions: Reaction[] = [],
): Message => ({
  ...row,
  reactions,
  author: author && { id: author.id, name: author.name, image: author.image ?? null },
  createdAt: row.createdAt.toISOString(),
  editedAt: row.editedAt?.toISOString() ?? null,
});

/** Only what belongs to the project, so nobody can find out the names of other people or tasks by guessing ids. */
async function findMentions(organizationId: string, body: string): Promise<Mention[]> {
  const ids = mentionedIds(body);
  const [users, tasks] = await Promise.all([
    ids.user.length === 0
      ? []
      : db
          .select({ id: user.id, label: user.name })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
          .where(and(eq(member.organizationId, organizationId), inArray(member.userId, ids.user))),
    ids.task.length === 0
      ? []
      : db
          .select({ id: task.id, label: task.title })
          .from(task)
          .where(and(eq(task.organizationId, organizationId), inArray(task.id, ids.task))),
  ]);
  return [...users.map((u) => ({ type: "user" as const, ...u })), ...tasks.map((t) => ({ type: "task" as const, ...t }))];
}

/** By message id. Those without any are left out. */
async function findReactions(messageIds: string[]): Promise<Map<string, Reaction[]>> {
  const found = new Map<string, Reaction[]>();
  if (messageIds.length === 0) return found;
  const rows = await db
    .select({ messageId: messageReaction.messageId, emoji: messageReaction.emoji, user: { id: user.id, name: user.name, image: user.image } })
    .from(messageReaction)
    .innerJoin(user, eq(user.id, messageReaction.userId))
    .where(inArray(messageReaction.messageId, messageIds))
    .orderBy(asc(messageReaction.createdAt), asc(messageReaction.userId));
  for (const { messageId, ...reaction } of rows) found.set(messageId, [...(found.get(messageId) ?? []), reaction]);
  return found;
}

const mentionedUsers = (mentions: Mention[]) => mentions.filter((m) => m.type === "user").map((m) => m.id);

async function findMessage(organizationId: string, id: string) {
  const [row] = await db
    .select()
    .from(message)
    .where(and(eq(message.id, id), eq(message.organizationId, organizationId)));
  return row;
}

/** 404 unless the hibajegy is in the organization. */
async function assertIssueInOrg(organizationId: string, issueId: string) {
  const [found] = await db
    .select({ id: issue.id })
    .from(issue)
    .where(and(eq(issue.id, issueId), eq(issue.organizationId, organizationId)));
  if (!found) throw new HTTPException(404, { message: "Ez a hibajegy már nem létezik" });
}

/** The chat room, or a hibajegy's thread. */
const inRoom = (issueId: string | undefined) => (issueId ? eq(message.issueId, issueId) : isNull(message.issueId));

export const messageRoutes = createOrgRouter()
  .use(requireOrg)

  /** A page of messages, oldest first. `next` is the `before` of the page with the ones preceding them. */
  .get("/", zValidator("query", listMessagesSchema), async (c) => {
    const { before, issueId } = c.req.valid("query");
    if (issueId) await assertIssueInOrg(c.var.organizationId, issueId);
    const rows = await db
      .select({ message, author: { id: user.id, name: user.name, image: user.image } })
      .from(message)
      .leftJoin(user, eq(user.id, message.authorId))
      .where(and(eq(message.organizationId, c.var.organizationId), inRoom(issueId), before ? lt(message.seq, before) : undefined))
      .orderBy(desc(message.seq))
      .limit(MESSAGES_PAGE_SIZE + 1);
    const page = rows.slice(0, MESSAGES_PAGE_SIZE);
    const reactions = await findReactions(page.map((row) => row.message.id));
    return c.json({
      messages: page.map((row) => toMessage(row.message, row.author, reactions.get(row.message.id))).reverse(),
      next: rows.length > page.length ? page.at(-1)!.message.seq : null,
    });
  })

  .get("/unread", async (c) => {
    const { organizationId, memberId, user } = c.var;
    const [me] = await db
      .select({ joinedAt: member.createdAt, seq: messageRead.seq })
      .from(member)
      .leftJoin(messageRead, eq(messageRead.memberId, member.id))
      .where(eq(member.id, memberId));
    const unread = await db.$count(
      message,
      and(
        eq(message.organizationId, organizationId),
        isNull(message.issueId), // threads have their own pages
        or(isNull(message.authorId), ne(message.authorId, user.id)),
        // What was said before they joined isn't news.
        me!.seq === null ? gt(message.createdAt, me!.joinedAt) : gt(message.seq, me!.seq),
      ),
    );
    return c.json({ unread });
  })

  .put("/read", zValidator("json", readMessagesSchema), async (c) => {
    const { seq } = c.req.valid("json");
    await db
      .insert(messageRead)
      .values({ memberId: c.var.memberId, seq })
      .onConflictDoUpdate({ target: messageRead.memberId, set: { seq: sql`greatest(${messageRead.seq}, excluded.seq)` } });
    // They've seen the messages that mention them, too.
    const seen = await db
      .update(notification)
      .set({ readAt: new Date() })
      .from(message)
      .where(
        and(
          eq(notification.memberId, c.var.memberId),
          isNull(notification.readAt),
          eq(message.id, notification.messageId),
          isNull(message.issueId),
          lte(message.seq, seq),
        ),
      )
      .returning({ id: notification.id });
    if (seen.length > 0) announce([c.var.memberId]);
    return c.json({ ok: true }, 200);
  })

  .post("/", zValidator("json", sendMessageSchema), async (c) => {
    const { id, body, issueId = null } = c.req.valid("json");
    const { organizationId, user } = c.var;
    const author = { id: user.id, name: user.name, image: user.image ?? null };
    const mentions = await findMentions(organizationId, body);
    const { row, notified } = await db.transaction(async (tx) => {
      if (issueId) {
        // Locked, so it can't be closed or deleted before the message is saved.
        const [thread] = await tx
          .select({ status: issue.status })
          .from(issue)
          .where(and(eq(issue.id, issueId), eq(issue.organizationId, organizationId)))
          .for("share");
        if (!thread) throw new HTTPException(404, { message: "Ez a hibajegy már nem létezik" });
        if (thread.status === "closed") throw new HTTPException(409, { message: "Lezárt hibajegyhez nem lehet hozzászólni" });
      }
      const [row] = await tx
        .insert(message)
        .values({ id, organizationId, issueId, authorId: user.id, body, mentions })
        .onConflictDoNothing({ target: message.id })
        .returning();
      return { row, notified: row ? await notifyMentioned(tx, { organizationId, actorId: user.id }, id, mentionedUsers(mentions)) : [] };
    });
    if (!row) {
      // Sent again because the first response got lost.
      const sent = await findMessage(organizationId, id);
      if (sent?.authorId !== user.id || sent.issueId !== issueId) throw new HTTPException(409, { message: "Nem sikerült elküldeni az üzenetet" });
      return c.json({ message: toMessage(sent, author, (await findReactions([id])).get(id)) }, 200);
    }
    const saved = toMessage(row, author);
    publish(organizationId, { type: "message.created", message: saved });
    announce(notified);
    if (issueId) await publishIssue(organizationId, issueId); // its comment count
    return c.json({ message: saved }, 201);
  })

  .patch("/:id", zValidator("json", editMessageSchema), async (c) => {
    const { body } = c.req.valid("json");
    const { organizationId, user } = c.var;
    const current = await findMessage(organizationId, c.req.param("id"));
    if (!current) throw notFound();
    if (current.authorId !== user.id) throw new HTTPException(403, { message: "Csak a saját üzenetedet szerkesztheted" });

    const found = await findMentions(organizationId, body);
    // Those mentioned earlier stay mentions even if they're gone by now.
    const { user: userIds, task: taskIds } = mentionedIds(body);
    const gone = current.mentions.filter(
      (m) => (m.type === "user" ? userIds : taskIds).includes(m.id) && !found.some((f) => f.type === m.type && f.id === m.id),
    );
    const earlier = mentionedUsers(current.mentions);
    const { row, notified } = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(message)
        .set({ body, mentions: [...found, ...gone], editedAt: new Date() })
        .where(eq(message.id, current.id))
        .returning();
      const added = mentionedUsers(found).filter((id) => !earlier.includes(id));
      return { row, notified: row ? await notifyMentioned(tx, { organizationId, actorId: user.id }, row.id, added) : [] };
    });
    if (!row) throw notFound();
    const reactions = (await findReactions([row.id])).get(row.id);
    const saved = toMessage(row, { id: user.id, name: user.name, image: user.image ?? null }, reactions);
    publish(organizationId, { type: "message.edited", message: saved });
    announce(notified);
    return c.json({ message: saved }, 200);
  })

  /** Reacting again replaces the previous one. */
  .put("/:id/reaction", zValidator("json", reactSchema), async (c) => {
    const { emoji } = c.req.valid("json");
    const { organizationId, user } = c.var;
    const id = c.req.param("id");
    await db.transaction(async (tx) => {
      // Locked, so it can't be deleted before the reaction is saved.
      const [found] = await tx
        .select({ id: message.id })
        .from(message)
        .where(and(eq(message.id, id), eq(message.organizationId, organizationId)))
        .for("key share");
      if (!found) throw notFound();
      await tx
        .insert(messageReaction)
        .values({ messageId: id, userId: user.id, emoji })
        .onConflictDoUpdate({ target: [messageReaction.messageId, messageReaction.userId], set: { emoji, createdAt: sql`now()` } });
    });
    publish(organizationId, { type: "message.reacted", id, user: { id: user.id, name: user.name, image: user.image ?? null }, emoji });
    return c.json({ ok: true }, 200);
  })

  .delete("/:id/reaction", async (c) => {
    const { organizationId, user } = c.var;
    const current = await findMessage(organizationId, c.req.param("id"));
    if (!current) throw notFound();
    await db.delete(messageReaction).where(and(eq(messageReaction.messageId, current.id), eq(messageReaction.userId, user.id)));
    publish(organizationId, {
      type: "message.reacted",
      id: current.id,
      user: { id: user.id, name: user.name, image: user.image ?? null },
      emoji: null,
    });
    return c.json({ ok: true }, 200);
  })

  .delete("/:id", async (c) => {
    const { organizationId, user, role } = c.var;
    const current = await findMessage(organizationId, c.req.param("id"));
    if (!current) throw notFound();
    if (role === "member" && current.authorId !== user.id) {
      throw new HTTPException(403, { message: "Csak a szerző vagy egy adminisztrátor törölheti az üzenetet" });
    }
    await db.delete(message).where(eq(message.id, current.id));
    publish(organizationId, { type: "message.deleted", id: current.id });
    if (current.issueId) await publishIssue(organizationId, current.issueId);
    return c.json({ ok: true }, 200);
  });
