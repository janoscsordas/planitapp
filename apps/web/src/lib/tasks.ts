import { queryOptions, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TASK_PRIORITIES, type CreateTaskInput, type MoveTaskInput, type Task, type TaskStatus, type UpdateTaskInput } from "@planit/shared";
import { api, inOrg, unwrap } from "./api";
import { today } from "./dates";
import { errorMessage } from "./utils";

const tasksKey = (organizationId: string) => ["tasks", organizationId];

export const tasksQuery = (organizationId: string) =>
  queryOptions({
    queryKey: tasksKey(organizationId),
    queryFn: async (): Promise<Task[]> => (await unwrap(api.tasks.$get({}, inOrg(organizationId)))).tasks,
    staleTime: 60_000, // kept current by the WebSocket (lib/realtime.ts)
  });

/** A list request that's already under way may not include a change we just learned about: start it over. */
function refetchIfLoading(queryClient: QueryClient, organizationId: string) {
  const queryKey = tasksKey(organizationId);
  if (queryClient.isFetching({ queryKey }) > 0) void queryClient.invalidateQueries({ queryKey });
}

/** Adds or replaces a task, unless what we have is newer (HTTP responses and WebSocket messages can arrive in any order). */
export function putTask(queryClient: QueryClient, organizationId: string, task: Task, { insert }: { insert: boolean }) {
  queryClient.setQueryData<Task[]>(tasksKey(organizationId), (tasks) => {
    if (!tasks) return tasks;
    const current = tasks.find((t) => t.id === task.id);
    if (!current) return insert ? [...tasks, task] : tasks;
    return task.updatedAt < current.updatedAt ? tasks : tasks.map((t) => (t === current ? task : t));
  });
  refetchIfLoading(queryClient, organizationId);
}

export function dropTask(queryClient: QueryClient, organizationId: string, id: string) {
  queryClient.setQueryData<Task[]>(tasksKey(organizationId), (tasks) => tasks?.filter((t) => t.id !== id));
  refetchIfLoading(queryClient, organizationId);
}

export function inColumn(tasks: Task[], status: TaskStatus): Task[] {
  return tasks.filter((t) => t.status === status).sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));
}

/** Open, and overdue or due by tomorrow, or within 3 days when its priority is urgent. */
export function isUrgent(task: Task): boolean {
  return task.status !== "done" && !!task.dueDate && task.dueDate <= today(task.priority === "urgent" ? 3 : 1);
}

/** The earliest due date comes first, then the most important. */
export function urgentTasks(tasks: Task[]): Task[] {
  return tasks
    .filter(isUrgent)
    .sort(
      (a, b) =>
        a.dueDate!.localeCompare(b.dueDate!) ||
        TASK_PRIORITIES.indexOf(b.priority) - TASK_PRIORITIES.indexOf(a.priority) ||
        (a.id < b.id ? -1 : 1),
    );
}

/** Where the server will put the task (see positionBefore in the API), for showing a move before it's confirmed. */
export function guessPosition(tasks: Task[], id: string, { status, beforeId }: MoveTaskInput): number {
  const column = inColumn(tasks, status).filter((t) => t.id !== id);
  const index = column.findIndex((t) => t.id === beforeId);
  if (index === -1) return (column.at(-1)?.position ?? 0) + 1024;
  const next = column[index]!.position;
  return index === 0 ? next - 1024 : (column[index - 1]!.position + next) / 2;
}

export function useTaskMutations(organizationId: string) {
  const queryClient = useQueryClient();
  const org = inOrg(organizationId);
  // Updates don't insert: the task may have been deleted while the request was under way.
  const update = (task: Task) => putTask(queryClient, organizationId, task, { insert: false });

  return {
    create: useMutation({
      mutationFn: async (json: CreateTaskInput) => (await unwrap(api.tasks.$post({ json }, org))).task,
      onSuccess: (task) => {
        putTask(queryClient, organizationId, task, { insert: true });
        toast.success("Feladat létrehozva");
      },
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült létrehozni a feladatot")),
    }),

    edit: useMutation({
      mutationFn: async ({ id, changes }: { id: string; changes: UpdateTaskInput }) =>
        (await unwrap(api.tasks[":id"].$patch({ param: { id }, json: changes }, org))).task,
      onSuccess: (task) => {
        update(task);
        toast.success("Feladat mentve");
      },
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült menteni a feladatot")),
    }),

    move: useMutation({
      mutationFn: async ({ id, to }: { id: string; to: MoveTaskInput }) =>
        (await unwrap(api.tasks[":id"].move.$post({ param: { id }, json: to }, org))).task,
      onMutate: ({ id, to }) => {
        queryClient.setQueryData<Task[]>(tasksKey(organizationId), (tasks) =>
          tasks?.map((t) => (t.id === id ? { ...t, status: to.status, position: guessPosition(tasks, id, to) } : t)),
        );
      },
      onSuccess: update,
      onError: (error) => {
        toast.error(errorMessage(error, "Nem sikerült áthelyezni a feladatot"));
        void queryClient.invalidateQueries({ queryKey: tasksKey(organizationId) });
      },
    }),

    remove: useMutation({
      mutationFn: (id: string) => unwrap(api.tasks[":id"].$delete({ param: { id } }, org)),
      onSuccess: (_, id) => {
        dropTask(queryClient, organizationId, id);
        toast.success("Feladat törölve");
      },
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült törölni a feladatot")),
    }),
  };
}
