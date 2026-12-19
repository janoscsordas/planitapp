import { zValidator } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";
import { and, count, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  ISSUES_PAGE_SIZE,
  createIssueSchema,
  listIssuesSchema,
  setIssueStatusSchema,
  updateIssueSchema,
  type Issue,
  type IssueStatus,
} from "@planit/shared";
import { db } from "../db";
import { issue, message, notification, task, user } from "../db/schema";
import { announce } from "../lib/notifications";
import { createOrgRouter } from "../lib/hono";
import { requireOrg, type OrgVariables } from "../middleware/auth";
import { publish } from "../realtime/hub";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const notFound = () => new HTTPException(404, { message: "Ez a hibajegy már nem létezik" });

const author = alias(user, "author");
const closer = alias(user, "closer");

const person = (p: { id: string; name: string; image: string | null } | null) => (p ? { id: p.id, name: p.name, image: p.image } : null);

/** Everything an Issue is made of. Filter it with `where`. */
function selectIssues(tx: Tx | typeof db = db) {
  return tx
    .select({
      issue,
      author: { id: author.id, name: author.name, image: author.image },
      closedBy: { id: closer.id, name: closer.name, image: closer.image },
      task: { id: task.id, title: task.title },
      commentCount: sql<number>`(select count(*) from ${message} where ${message.issueId} = ${issue.id})::int`,
    })
    .from(issue)
    .leftJoin(author, eq(author.id, issue.createdBy))
    .leftJoin(closer, eq(closer.id, issue.closedBy))
    .leftJoin(task, eq(task.id, issue.taskId))
    .$dynamic();
}

type IssueRow = Awaited<ReturnType<ReturnType<typeof selectIssues>["execute"]>>[number];

const toIssue = ({ issue: row, author, closedBy, task, commentCount }: IssueRow): Issue => ({
  id: row.id,
  number: row.number,
  title: row.title,
  description: row.description,
  labels: row.labels,
  status: row.status,
  task: task?.id ? { id: task.id, title: task.title } : null,
  author: person(author),
  closedBy: person(closedBy),
  commentCount,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  closedAt: row.closedAt?.toISOString() ?? null,
});

/** As it is now, or undefined when it isn't in the organization. */
export async function findIssue(organizationId: string, id: string, tx: Tx | typeof db = db): Promise<Issue | undefined> {
  const [row] = await selectIssues(tx).where(and(eq(issue.id, id), eq(issue.organizationId, organizationId)));
  return row && toIssue(row);
}

/** Tells everyone in the organization how it is now. Call it after the change is committed. */
export async function publishIssue(organizationId: string, id: string) {
  const found = await findIssue(organizationId, id);
  if (found) publish(organizationId, { type: "issue.saved", issue: found });
  return found;
}

async function lockIssue(tx: Tx, organizationId: string, id: string) {
  const [row] = await tx
    .select()
    .from(issue)
    .where(and(eq(issue.id, id), eq(issue.organizationId, organizationId)))
    .for("update");
  if (!row) throw notFound();
  return row;
}

/** Its creator, and the owner and admins. */
function assertCanManage(c: { var: OrgVariables }, row: typeof issue.$inferSelect, action: string) {
  if (c.var.role === "member" && row.createdBy !== c.var.user.id) {
    throw new HTTPException(403, { message: `Csak a hibajegy létrehozója vagy egy adminisztrátor ${action}` });
  }
}

async function assertTaskInOrg(tx: Tx, organizationId: string, taskId: string | null | undefined) {
  if (!taskId) return;
  const [found] = await tx
    .select({ id: task.id })
    .from(task)
    .where(and(eq(task.id, taskId), eq(task.organizationId, organizationId)));
  if (!found) throw new HTTPException(400, { message: "Ez a feladat nem létezik" });
}

/** `%`, `_` and `\` match themselves. */
const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const issueRoutes = createOrgRouter()
  .use(requireOrg)

  /** A page of them, newest first, and how many there are with each status (with the same label and search). */
  .get("/", zValidator("query", listIssuesSchema), async (c) => {
    const { page, status, label, q } = c.req.valid("query");
    const { organizationId } = c.var;
    const number = q?.match(/^#?(\d{1,9})$/)?.[1];
    const filters: (SQL | undefined)[] = [
      eq(issue.organizationId, organizationId),
      label ? sql`${label} = any(${issue.labels})` : undefined,
      q ? or(ilike(issue.title, likePattern(q)), number ? eq(issue.number, Number(number)) : undefined) : undefined,
    ];
    const [rows, counts] = await Promise.all([
      selectIssues()
        .where(and(...filters, status === "all" ? undefined : eq(issue.status, status)))
        .orderBy(desc(issue.number))
        .limit(ISSUES_PAGE_SIZE)
        .offset((page - 1) * ISSUES_PAGE_SIZE),
      db
        .select({ status: issue.status, count: count() })
        .from(issue)
        .where(and(...filters))
        .groupBy(issue.status),
    ]);
    const byStatus: Record<IssueStatus, number> = { open: 0, closed: 0 };
    for (const row of counts) byStatus[row.status] = row.count;
    const total = status === "all" ? byStatus.open + byStatus.closed : byStatus[status];
    return c.json({ issues: rows.map(toIssue), total, counts: byStatus, page, pageSize: ISSUES_PAGE_SIZE }, 200);
  })

  /** Those in use in the project, the most used first. */
  .get("/labels", async (c) => {
    const rows = await db.execute<{ label: string }>(sql`
      select label from ${issue}, unnest(${issue.labels}) as label
      where ${issue.organizationId} = ${c.var.organizationId}
      group by label order by count(*) desc, label limit 100`);
    const labels: string[] = [...rows].map((r) => r.label);
    return c.json({ labels }, 200);
  })

  .get("/:id", async (c) => {
    const found = await findIssue(c.var.organizationId, c.req.param("id"));
    if (!found) throw notFound();
    return c.json({ issue: found }, 200);
  })

  /** They've seen its thread, and the messages in it that mention them. */
  .put("/:id/read", async (c) => {
    const { memberId, organizationId } = c.var;
    const seen = await db
      .update(notification)
      .set({ readAt: new Date() })
      .from(message)
      .where(
        and(
          eq(notification.memberId, memberId),
          isNull(notification.readAt),
          eq(message.id, notification.messageId),
          eq(message.organizationId, organizationId),
          eq(message.issueId, c.req.param("id")),
        ),
      )
      .returning({ id: notification.id });
    if (seen.length > 0) announce([memberId]);
    return c.json({ ok: true }, 200);
  })

  .post("/", zValidator("json", createIssueSchema), async (c) => {
    const input = c.req.valid("json");
    const { organizationId, user } = c.var;
    const id = await db.transaction(async (tx) => {
      await assertTaskInOrg(tx, organizationId, input.taskId);
      // Numbers are given out one at a time in each organization.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`issues:${organizationId}`}, 0))`);
      const [last] = await tx
        .select({ number: sql<number>`coalesce(max(${issue.number}), 0)::int` })
        .from(issue)
        .where(eq(issue.organizationId, organizationId));
      const [row] = await tx
        .insert(issue)
        .values({ ...input, organizationId, number: last!.number + 1, createdBy: user.id })
        .returning({ id: issue.id });
      return row!.id;
    });
    const saved = await publishIssue(organizationId, id);
    return c.json({ issue: saved! }, 201);
  })

  .patch("/:id", zValidator("json", updateIssueSchema), async (c) => {
    const input = c.req.valid("json");
    const { organizationId } = c.var;
    const id = c.req.param("id");
    await db.transaction(async (tx) => {
      const current = await lockIssue(tx, organizationId, id);
      assertCanManage(c, current, "szerkesztheti");
      await assertTaskInOrg(tx, organizationId, input.taskId);
      await tx
        .update(issue)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(issue.id, id));
    });
    const saved = await publishIssue(organizationId, id);
    if (!saved) throw notFound();
    return c.json({ issue: saved }, 200);
  })

  /** Closing and reopening. */
  .put("/:id/status", zValidator("json", setIssueStatusSchema), async (c) => {
    const { status } = c.req.valid("json");
    const { organizationId, user } = c.var;
    const id = c.req.param("id");
    await db.transaction(async (tx) => {
      const current = await lockIssue(tx, organizationId, id);
      assertCanManage(c, current, status === "closed" ? "zárhatja le" : "nyithatja meg újra");
      if (current.status === status) return;
      const now = new Date();
      await tx
        .update(issue)
        .set(status === "closed" ? { status, closedAt: now, closedBy: user.id, updatedAt: now } : { status, closedAt: null, closedBy: null, updatedAt: now })
        .where(eq(issue.id, id));
    });
    const saved = await publishIssue(organizationId, id);
    if (!saved) throw notFound();
    return c.json({ issue: saved }, 200);
  })

  .delete("/:id", async (c) => {
    const { organizationId } = c.var;
    const id = c.req.param("id");
    await db.transaction(async (tx) => {
      const current = await lockIssue(tx, organizationId, id);
      assertCanManage(c, current, "törölheti");
      await tx.delete(issue).where(eq(issue.id, id)); // its messages and their notifications go with it
    });
    publish(organizationId, { type: "issue.deleted", id });
    return c.json({ ok: true }, 200);
  });
