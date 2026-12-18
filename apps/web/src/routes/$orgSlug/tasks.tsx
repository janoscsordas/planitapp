import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AlarmClockIcon, ListIcon, PlusIcon, SearchIcon, SquareKanbanIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, type MoveTaskInput, type TaskStatus } from "@planit/shared";
import { useActiveOrg } from "@/lib/org";
import { inColumn, isUrgent, tasksQuery, useTaskMutations } from "@/lib/tasks";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Mascot } from "@/components/mascot";
import { PageHeader } from "@/components/page-header";
import { TaskBoard } from "@/components/tasks/task-board";
import { TaskList } from "@/components/tasks/task-list";
import { TaskDialog } from "@/components/tasks/task-dialog";

export const Route = createFileRoute("/$orgSlug/tasks")({
  /** `task` is the open one, so a task can be linked to. `urgent` shows only the urgent ones, see isUrgent. */
  validateSearch: z.object({ task: z.string().optional(), urgent: z.boolean().optional() }),
  loader: ({ context: { queryClient, organizationId } }) => queryClient.query({ ...tasksQuery(organizationId), staleTime: "static" }),
  component: TasksPage,
});

const views = [
  { value: "board", label: "Tábla", icon: SquareKanbanIcon },
  { value: "list", label: "Lista", icon: ListIcon },
] as const;
type View = (typeof views)[number]["value"];

const VIEW_STORAGE_KEY = "tasks-view";

function TasksPage() {
  const { organizationId } = Route.useRouteContext();
  const { org, session, canManage } = useActiveOrg();
  const { task: openId, urgent = false } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: tasks } = useSuspenseQuery(tasksQuery(organizationId));
  const { create, edit, move, remove } = useTaskMutations(organizationId);

  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "board"));
  const [creating, setCreating] = useState<TaskStatus | null>(null);
  const [search, setSearch] = useState("");
  const searched = useDeferredValue(search); // typing doesn't wait for the tasks to re-render
  const [assignee, setAssignee] = useState("all");
  const [priority, setPriority] = useState("all");

  const members = org.members;
  const myMemberId = members.find((m) => m.userId === session.user.id)?.id;
  const openTask = tasks.find((t) => t.id === openId);

  // The board and the list are memoized, so what they're given has to be stable.
  const open = useCallback((task?: string) => navigate({ search: (prev) => ({ ...prev, task }), resetScroll: false }), [navigate]);
  const { mutate: mutateMove } = move;
  const moveTask = useCallback((id: string, to: MoveTaskInput) => mutateMove({ id, to }), [mutateMove]);
  const setUrgent = (on: boolean) => navigate({ search: (prev) => ({ ...prev, urgent: on || undefined }), replace: true, resetScroll: false });

  function switchView(next: View) {
    setView(next);
    localStorage.setItem(VIEW_STORAGE_KEY, next);
  }

  /** To the top of the column, like a status change in the dialog. */
  const changeStatus = useCallback(
    (id: string, status: TaskStatus) => moveTask(id, { status, beforeId: inColumn(tasks, status)[0]?.id ?? null }),
    [moveTask, tasks],
  );

  // A stale link, or somebody deleted it while it was open.
  const missing = !!openId && !openTask;
  useEffect(() => {
    if (!missing) return;
    toast.info("Ez a feladat már nem érhető el", { id: "task-missing" });
    void navigate({ search: (prev) => ({ ...prev, task: undefined }), replace: true, resetScroll: false });
  }, [missing]);

  const filtered = useMemo(() => {
    const text = searched.trim().toLocaleLowerCase("hu");
    return tasks.filter(
      (t) =>
        (!text || `${t.title}\n${t.description}`.toLocaleLowerCase("hu").includes(text)) &&
        (assignee === "all" || (assignee === "none" ? t.assigneeIds.length === 0 : t.assigneeIds.includes(assignee))) &&
        (priority === "all" || t.priority === priority) &&
        (!urgent || isUrgent(t)),
    );
  }, [tasks, searched, assignee, priority, urgent]);
  const isFiltering = search.trim() !== "" || assignee !== "all" || priority !== "all" || urgent;

  return (
    <div data-wide className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Feladatok"
        detail={`${tasks.length} feladat`}
        actions={
          <>
            <div role="group" aria-label="Nézet" className="flex h-8 items-center gap-0.5 rounded-md border bg-muted/40 p-0.5">
              {views.map(({ value, label, icon: Icon }) => (
                <Button
                  key={value}
                  variant="ghost"
                  size="sm"
                  aria-label={label}
                  aria-pressed={view === value}
                  onClick={() => switchView(value)}
                  className="h-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
                >
                  <Icon />
                  <span className="max-sm:hidden">{label}</span>
                </Button>
              ))}
            </div>
            <Button size="sm" className="max-sm:size-8" onClick={() => setCreating("todo")}>
              <PlusIcon />
              <span className="max-sm:sr-only">Új feladat</span>
            </Button>
          </>
        }
      />

      {tasks.length === 0 ? (
        <NoTasks onAdd={() => setCreating("todo")} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <InputGroup className="max-sm:col-span-2 sm:w-64">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput type="search" aria-label="Keresés a feladatok között" placeholder="Keresés…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </InputGroup>
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger className="w-full min-w-0 sm:w-auto" aria-label="Szűrés felelős szerint">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Minden felelős</SelectItem>
                {myMemberId && <SelectItem value={myMemberId}>Saját feladataim</SelectItem>}
                <SelectItem value="none">Nincs felelős</SelectItem>
                {members
                  .filter((m) => m.id !== myMemberId)
                  .map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.user.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger className="w-full min-w-0 sm:w-auto" aria-label="Szűrés prioritás szerint">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Minden prioritás</SelectItem>
                {TASK_PRIORITIES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {TASK_PRIORITY_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              aria-pressed={urgent}
              onClick={() => setUrgent(!urgent)}
              className="font-normal max-sm:col-span-2 aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:text-brand"
            >
              <AlarmClockIcon /> Sürgős feladatok
            </Button>
            {isFiltering && (
              <Button
                variant="ghost"
                className="max-sm:col-span-2"
                onClick={() => {
                  setSearch("");
                  setAssignee("all");
                  setPriority("all");
                  if (urgent) void setUrgent(false);
                }}
              >
                Szűrők törlése
              </Button>
            )}
          </div>

          {view === "board" ? (
            <TaskBoard
              tasks={filtered}
              allTasks={tasks}
              members={members}
              onOpen={open}
              onAdd={setCreating}
              onMove={moveTask}
              onStatusChange={changeStatus}
            />
          ) : (
            <TaskList tasks={filtered} members={members} onOpen={open} onStatusChange={changeStatus} />
          )}
        </>
      )}

      {creating && (
        <TaskDialog
          task={null}
          defaultStatus={creating}
          members={members}
          onClose={() => setCreating(null)}
          onCreate={create.mutateAsync}
          onEdit={async () => {}}
          onDelete={() => {}}
        />
      )}
      {openTask && (
        <TaskDialog
          key={openTask.id}
          task={openTask}
          members={members}
          canDelete={canManage || openTask.createdBy === session.user.id}
          onClose={() => open()}
          onCreate={async () => {}}
          onEdit={(changes) => edit.mutateAsync({ id: openTask.id, changes })}
          onDelete={async () => {
            await open(); // close first: a deleted task that's still open counts as missing
            remove.mutate(openTask.id);
          }}
        />
      )}
    </div>
  );
}

/** Instead of the board or list while the project has no tasks at all. */
function NoTasks({ onAdd }: { onAdd: () => void }) {
  return (
    <Empty className="border py-16">
      <EmptyHeader>
        <Mascot mood="happy" className="mb-2 w-32" />
        <EmptyTitle>
          <h2>Még üres a tábla</h2>
        </EmptyTitle>
        <EmptyDescription>Planie már keresi az első feladatot. Vedd fel, és jelöld ki, ki a felelőse.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={onAdd}>
          <PlusIcon /> Első feladat felvétele
        </Button>
      </EmptyContent>
    </Empty>
  );
}
