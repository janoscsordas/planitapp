import { and, eq, inArray, isNull, ne, or } from "drizzle-orm";
import type { NotificationType, Task } from "@planit/shared";
import { db } from "../db";
import { member, notification } from "../db/schema";
import { publishTo } from "../realtime/hub";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/*
 * Saved in the same transaction as what they're about. Both functions return the members whose notifications
 * changed, to be passed to announce() after the commit. Nobody is notified of what they did themselves.
 */

export const announce = (memberIds: string[]) => {
  for (const id of new Set(memberIds)) publishTo(id, { type: "notifications.changed" });
};

interface Context {
  organizationId: string;
  /** User id of who did it. */
  actorId: string;
}

export async function notifyMentioned(tx: Tx, { organizationId, actorId }: Context, messageId: string, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return [];
  const members = await tx
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), inArray(member.userId, userIds), ne(member.userId, actorId)));
  if (members.length > 0) {
    await tx.insert(notification).values(members.map(({ id }) => ({ memberId: id, type: "mention" as const, actorId, messageId })));
  }
  return members.map((m) => m.id);
}

/** A new one replaces these about the same task if they're unread, so changing it back and forth doesn't pile them up. */
const REPLACES: Partial<Record<NotificationType, NotificationType[]>> = {
  assigned: ["assigned"],
  completed: ["completed", "reopened"],
  reopened: ["completed", "reopened"],
  due_changed: ["due_changed"],
};

/** Tells those assigned to the task and its creator. `before` is null when it has just been created. */
export async function notifyTaskSaved(tx: Tx, { organizationId, actorId }: Context, before: Task | null, after: Task): Promise<string[]> {
  const changed = new Set<string>();

  const dropUnread = async (memberIds: string[], types: NotificationType[]) => {
    const dropped = await tx
      .delete(notification)
      .where(
        and(
          inArray(notification.memberId, memberIds),
          eq(notification.taskId, after.id),
          inArray(notification.type, types),
          isNull(notification.readAt),
        ),
      )
      .returning({ memberId: notification.memberId });
    for (const { memberId } of dropped) changed.add(memberId);
  };

  const unassigned = before?.assigneeIds.filter((id) => !after.assigneeIds.includes(id)) ?? [];
  if (unassigned.length > 0) await dropUnread(unassigned, ["assigned"]);

  const updates: NotificationType[] = [];
  if (before && (before.status === "done") !== (after.status === "done")) updates.push(after.status === "done" ? "completed" : "reopened");
  if (before && before.dueDate !== after.dueDate) updates.push("due_changed");

  const newlyAssigned = after.assigneeIds.filter((id) => !before?.assigneeIds.includes(id));
  if (updates.length === 0 && newlyAssigned.length === 0) return [...changed];
  // Without this, there would be no condition left below, and everyone would be told.
  if (after.assigneeIds.length === 0 && !after.createdBy) return [...changed];

  const people = await tx
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.organizationId, organizationId),
        ne(member.userId, actorId),
        or(
          after.assigneeIds.length > 0 ? inArray(member.id, after.assigneeIds) : undefined,
          after.createdBy ? eq(member.userId, after.createdBy) : undefined,
        ),
      ),
    );

  for (const type of ["assigned", ...updates] as const) {
    // Being assigned says it all: what else changed at the same time isn't news to them.
    const memberIds = people.map((p) => p.id).filter((id) => newlyAssigned.includes(id) === (type === "assigned"));
    if (memberIds.length === 0) continue;
    await dropUnread(memberIds, REPLACES[type]!);
    await tx.insert(notification).values(memberIds.map((memberId) => ({ memberId, type, actorId, taskId: after.id })));
    for (const id of memberIds) changed.add(id);
  }
  return [...changed];
}
