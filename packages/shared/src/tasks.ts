import { z } from "zod";

/** Board columns, in order. */
export const TASK_STATUSES = ["todo", "in_progress", "review", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "Teendő",
  in_progress: "Folyamatban",
  review: "Ellenőrzés",
  done: "Kész",
};

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Alacsony",
  medium: "Közepes",
  high: "Magas",
  urgent: "Sürgős",
};

/** The board loads every open task, but only this many of the most recently finished ones. */
export const DONE_TASKS_LIMIT = 100;

/** A task as sent over HTTP and WebSocket. */
export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** Calendar day (YYYY-MM-DD), independent of time zones. */
  dueDate: string | null;
  /** Order inside the column, ascending. */
  position: number;
  /** Organization MEMBER ids (not user ids). */
  assigneeIds: string[];
  /** User id, or null when the account was deleted. */
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

const fields = {
  title: z.string().trim().min(1, "Add meg a feladat nevét").max(200, "A név legfeljebb 200 karakter lehet"),
  description: z.string().trim().max(10_000, "A leírás legfeljebb 10 000 karakter lehet"),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  dueDate: z.iso.date("Érvénytelen dátum").nullable(),
  assigneeIds: z.array(z.string()).max(50, "Legfeljebb 50 felelős adható meg"),
};

export const createTaskSchema = z.object({
  ...fields,
  description: fields.description.default(""),
  status: fields.status.default("todo"),
  priority: fields.priority.default("medium"),
  dueDate: fields.dueDate.default(null),
  assigneeIds: fields.assigneeIds.default([]),
});
export type CreateTaskInput = z.input<typeof createTaskSchema>;

/** Only the fields that are present change, so people editing different fields don't overwrite each other. */
export const updateTaskSchema = z.object(fields).partial();
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;

export const moveTaskSchema = z.object({
  status: fields.status,
  /** Place the task right before this one, or at the end of the column when null. */
  beforeId: z.string().nullable(),
});
export type MoveTaskInput = z.input<typeof moveTaskSchema>;
