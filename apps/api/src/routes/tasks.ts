import { zValidator } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";
import { and, asc, desc, eq, inArray, lt, max, min, ne, sql } from "drizzle-orm";
import {
  DONE_TASKS_LIMIT,
  createTaskSchema,
  moveTaskSchema,
  updateTaskSchema,
  type Task,
  type TaskStatus,
} from "@planit/shared";
import { db } from "../db";
import { member, task, taskAssignee } from "../db/schema";
import { createOrgRouter } from "../lib/hono";
import { announce, notifyTaskSaved } from "../lib/notifications";
import { requireOrg } from "../middleware/auth";
import { publish } from "../realtime/hub";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Row = typeof task.$inferSelect;

const POSITION_STEP = 1024;
const MIN_POSITION_GAP = 1e-6;

const notFound = () => new HTTPException(404, { message: "Ez a feladat már nem létezik" });

const toTask = ({ organizationId: _, ...row }: Row, assigneeIds: string[]): Task => ({
  ...row,
  assigneeIds,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  completedAt: row.completedAt?.toISOString() ?? null,
});

async function withAssignees(tx: Tx | typeof db, rows: Row[]): Promise<Task[]> {
  if (rows.length === 0) return [];
  const assignees = await tx
    .select()
    .from(taskAssignee)
    .where(inArray(taskAssignee.taskId, rows.map((r) => r.id)));
  const byTask = new Map(rows.map((r) => [r.id, [] as string[]]));
  for (const a of assignees) byTask.get(a.taskId)!.push(a.memberId);
  return rows.map((row) => toTask(row, byTask.get(row.id)!));
}

/** Serializes everything that assigns positions, so two people can't put tasks in the same spot. Held until commit. */
async function lockBoard(tx: Tx, organizationId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${organizationId}, 0))`);
}

const inColumn = (organizationId: string, status: TaskStatus) => and(eq(task.organizationId, organizationId), eq(task.status, status));

async function topOfColumn(tx: Tx, organizationId: string, status: TaskStatus) {
  const [row] = await tx.select({ value: min(task.position) }).from(task).where(inColumn(organizationId, status));
  return (row?.value ?? 0) - POSITION_STEP;
}

/** Position right before `beforeId`, or after the last task. Null when there's no room left between the neighbors. */
async function positionBefore(tx: Tx, organizationId: string, status: TaskStatus, taskId: string, beforeId: string | null) {
  const others = and(inColumn(organizationId, status), ne(task.id, taskId));
  const [next] = beforeId
    ? await tx.select({ position: task.position }).from(task).where(and(others, eq(task.id, beforeId)))
    : [];
  // Also when `beforeId` was moved or deleted in the meantime.
  if (!next) {
    const [last] = await tx.select({ value: max(task.position) }).from(task).where(others);
    return (last?.value ?? 0) + POSITION_STEP;
  }
  const [previous] = await tx.select({ value: max(task.position) }).from(task).where(and(others, lt(task.position, next.position)));
  if (previous?.value == null) return next.position - POSITION_STEP;
  return next.position - previous.value < MIN_POSITION_GAP ? null : (previous.value + next.position) / 2;
}

async function spreadColumn(tx: Tx, organizationId: string, status: TaskStatus) {
  await tx.execute(sql`
    update ${task} set position = ranked.rank * ${POSITION_STEP}::int, updated_at = ${new Date().toISOString()}::timestamptz
    from (select id, row_number() over (order by position, id) as rank from ${task} where ${inColumn(organizationId, status)}) as ranked
    where ${task.id} = ranked.id`);
}

async function setAssignees(tx: Tx, organizationId: string, taskId: string, ids: string[]) {
  const memberIds = [...new Set(ids)];
  if (memberIds.length > 0) {
    const found = await tx
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.organizationId, organizationId), inArray(member.id, memberIds)));
    if (found.length !== memberIds.length) throw new HTTPException(400, { message: "Csak a projekt tagja lehet felelős" });
  }
  await tx.delete(taskAssignee).where(eq(taskAssignee.taskId, taskId));
  if (memberIds.length > 0) await tx.insert(taskAssignee).values(memberIds.map((memberId) => ({ taskId, memberId })));
}

/** Loads a task and locks its row until commit. */
async function lockTask(tx: Tx, organizationId: string, id: string) {
  const [row] = await tx
    .select()
    .from(task)
    .where(and(eq(task.id, id), eq(task.organizationId, organizationId)))
    .for("update");
  if (!row) throw notFound();
  return row;
}

const completedAt = (current: Row, status: TaskStatus) => (status === "done" ? (current.completedAt ?? new Date()) : null);

export const taskRoutes = createOrgRouter()
  .use(requireOrg)

  .get("/", async (c) => {
    const organizationId = c.var.organizationId;
    const [open, done] = await Promise.all([
      db.select().from(task).where(and(eq(task.organizationId, organizationId), ne(task.status, "done"))),
      db.select().from(task).where(inColumn(organizationId, "done")).orderBy(desc(task.completedAt), asc(task.id)).limit(DONE_TASKS_LIMIT),
    ]);
    return c.json({ tasks: await withAssignees(db, [...open, ...done]) });
  })

  .post("/", zValidator("json", createTaskSchema), async (c) => {
    const { assigneeIds, ...input } = c.req.valid("json");
    const organizationId = c.var.organizationId;

    const { saved, notified } = await db.transaction(async (tx) => {
      await lockBoard(tx, organizationId);
      const now = new Date();
      const [row] = await tx
        .insert(task)
        .values({
          ...input,
          organizationId,
          createdBy: c.var.user.id,
          position: await topOfColumn(tx, organizationId, input.status),
          createdAt: now,
          updatedAt: now,
          completedAt: input.status === "done" ? now : null,
        })
        .returning();
      await setAssignees(tx, organizationId, row!.id, assigneeIds);
      const saved = (await withAssignees(tx, [row!]))[0]!;
      return { saved, notified: await notifyTaskSaved(tx, { organizationId, actorId: c.var.user.id }, null, saved) };
    });

    publish(organizationId, { type: "task.saved", task: saved });
    announce(notified);
    return c.json({ task: saved }, 201);
  })

  .patch("/:id", zValidator("json", updateTaskSchema), async (c) => {
    const { assigneeIds, ...input } = c.req.valid("json");
    const organizationId = c.var.organizationId;

    const { saved, notified } = await db.transaction(async (tx) => {
      // Always the board before the row, so that concurrent edits can't deadlock.
      if (input.status) await lockBoard(tx, organizationId);
      const current = await lockTask(tx, organizationId, c.req.param("id"));
      const before = (await withAssignees(tx, [current]))[0]!;
      const statusChange =
        input.status && input.status !== current.status
          ? { position: await topOfColumn(tx, organizationId, input.status), completedAt: completedAt(current, input.status) }
          : {};
      if (assigneeIds) await setAssignees(tx, organizationId, current.id, assigneeIds);
      const [row] = await tx
        .update(task)
        .set({ ...input, ...statusChange, updatedAt: new Date() })
        .where(eq(task.id, current.id))
        .returning();
      const saved = (await withAssignees(tx, [row!]))[0]!;
      return { saved, notified: await notifyTaskSaved(tx, { organizationId, actorId: c.var.user.id }, before, saved) };
    });

    publish(organizationId, { type: "task.saved", task: saved });
    announce(notified);
    return c.json({ task: saved }, 200);
  })

  /** Drag and drop. */
  .post("/:id/move", zValidator("json", moveTaskSchema), async (c) => {
    const { status, beforeId } = c.req.valid("json");
    const organizationId = c.var.organizationId;

    const { saved, spread, notified } = await db.transaction(async (tx) => {
      await lockBoard(tx, organizationId);
      const current = await lockTask(tx, organizationId, c.req.param("id"));
      let position = await positionBefore(tx, organizationId, status, current.id, beforeId);
      const spread = position === null;
      if (position === null) {
        await spreadColumn(tx, organizationId, status);
        position = await positionBefore(tx, organizationId, status, current.id, beforeId);
      }
      const [row] = await tx
        .update(task)
        .set({ status, position: position!, completedAt: completedAt(current, status), updatedAt: new Date() })
        .where(eq(task.id, current.id))
        .returning();
      const saved = (await withAssignees(tx, [row!]))[0]!;
      const before = { ...saved, status: current.status }; // nothing else that matters can change here
      return { saved, spread, notified: await notifyTaskSaved(tx, { organizationId, actorId: c.var.user.id }, before, saved) };
    });

    publish(organizationId, spread ? { type: "tasks.changed" } : { type: "task.saved", task: saved });
    announce(notified);
    return c.json({ task: saved }, 200);
  })

  .delete("/:id", async (c) => {
    const { organizationId, user, role } = c.var;
    const id = c.req.param("id");

    await db.transaction(async (tx) => {
      const current = await lockTask(tx, organizationId, id);
      if (role === "member" && current.createdBy !== user.id) {
        throw new HTTPException(403, { message: "Csak a létrehozó vagy egy adminisztrátor törölheti a feladatot" });
      }
      await tx.delete(task).where(eq(task.id, id));
    });

    publish(organizationId, { type: "task.deleted", id });
    return c.json({ ok: true }, 200);
  });
