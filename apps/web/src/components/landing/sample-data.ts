import type { Task } from "@planit/shared";
import { today } from "@/lib/dates";
import type { TaskMember } from "@/components/tasks/task-meta";

/** A made-up team for the demos on the landing page. */
export const sampleMembers: TaskMember[] = [
  { id: "anna", userId: "anna", user: { name: "Kovács Anna" } },
  { id: "bence", userId: "bence", user: { name: "Nagy Bence" } },
  { id: "eszter", userId: "eszter", user: { name: "Tóth Eszter" } },
];

export function sampleTask(task: Pick<Task, "id" | "title"> & Partial<Task>): Task {
  const now = new Date().toISOString();
  return {
    description: "",
    status: "todo",
    priority: "medium",
    dueDate: null,
    position: 0,
    assigneeIds: [],
    createdBy: "anna",
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    ...task,
  };
}

/** A function, so the due dates are relative to when the page is opened. */
export const sampleTasks = (): Task[] => [
  sampleTask({ id: "1", position: 1, title: "Hírlevél megírása a nyitásról", dueDate: today(4), assigneeIds: ["eszter"] }),
  sampleTask({ id: "2", position: 2, title: "Szállítási díjak egyeztetése a futárral", priority: "high", dueDate: today(1), assigneeIds: ["bence"] }),
  sampleTask({ id: "3", position: 3, title: "Csomagolóanyag rendelése", priority: "low" }),
  sampleTask({ id: "4", position: 1, status: "in_progress", title: "Termékfotók feltöltése", description: "A bögrék és a vászontáskák még hiányoznak.", dueDate: today(), assigneeIds: ["anna", "eszter"] }),
  sampleTask({ id: "5", position: 2, status: "in_progress", title: "Bankkártyás fizetés beállítása", priority: "urgent", dueDate: today(2), assigneeIds: ["bence"] }),
  sampleTask({ id: "6", position: 1, status: "review", title: "Kezdőlap szövegei", priority: "high", assigneeIds: ["anna"] }),
  sampleTask({ id: "7", position: 1, status: "done", title: "Domain megvásárlása", assigneeIds: ["bence"] }),
  sampleTask({ id: "8", position: 2, status: "done", title: "Logó kiválasztása", assigneeIds: ["anna", "bence", "eszter"] }),
];
