import { useState } from "react";
import { ListIcon, PlusIcon, SquareKanbanIcon } from "lucide-react";
import type { MoveTaskInput, TaskStatus } from "@planit/shared";
import { guessPosition, inColumn } from "@/lib/tasks";
import { homeNav, manageNav, workspaceNav } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { TaskBoard } from "@/components/tasks/task-board";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskList } from "@/components/tasks/task-list";
import { sampleMembers, sampleTask, sampleTasks } from "./sample-data";

const views = [
  { value: "board", label: "Tábla", icon: SquareKanbanIcon },
  { value: "list", label: "Lista", icon: ListIcon },
] as const;

/** The app's own board, list and dialog on sample tasks, framed like the real page.
 * Fills its parent, which has to have a height: the tasks scroll under the heading, so switching views never resizes it. Nothing is saved. Default export, because it's loaded lazily. */
export default function DemoBoard() {
  const [tasks, setTasks] = useState(sampleTasks);
  const [view, setView] = useState<"board" | "list">("board");
  const [creating, setCreating] = useState<TaskStatus | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const openTask = tasks.find((t) => t.id === openId);

  const move = (id: string, to: MoveTaskInput) =>
    setTasks((all) => all.map((t) => (t.id === id ? { ...t, status: to.status, position: guessPosition(all, id, to) } : t)));
  const moveToTop = (id: string, status: TaskStatus) => move(id, { status, beforeId: inColumn(tasks, status)[0]?.id ?? null });

  return (
    <>
      <div className="flex h-full">
        <DemoSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-5 sm:px-6 sm:pt-6">
            <p className="text-xl font-semibold tracking-tight">Feladatok</p>
            <div className="flex items-center gap-2">
              <div role="group" aria-label="Nézet" className="flex h-9 items-center gap-0.5 rounded-md border bg-muted/40 p-0.5">
                {views.map(({ value, label, icon: Icon }) => (
                  <Button
                    key={value}
                    variant="ghost"
                    size="sm"
                    aria-label={label}
                    aria-pressed={view === value}
                    onClick={() => setView(value)}
                    className="h-full text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
                  >
                    <Icon />
                    <span className="max-sm:hidden">{label}</span>
                  </Button>
                ))}
              </div>
              <Button onClick={() => setCreating("todo")}>
                <PlusIcon /> Új feladat
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6">
            {view === "board" ? (
              <TaskBoard tasks={tasks} members={sampleMembers} onOpen={setOpenId} onAdd={setCreating} onMove={move} onStatusChange={moveToTop} />
            ) : (
              <TaskList tasks={tasks} members={sampleMembers} onOpen={setOpenId} onStatusChange={moveToTop} />
            )}
          </div>
        </div>
      </div>
      {creating && (
        <TaskDialog
          task={null}
          defaultStatus={creating}
          members={sampleMembers}
          onClose={() => setCreating(null)}
          onCreate={async (values) => {
            const id = crypto.randomUUID();
            setTasks((all) => [
              ...all,
              sampleTask({ ...values, id, position: guessPosition(all, id, { status: values.status, beforeId: null }) }),
            ]);
          }}
          onEdit={async () => {}}
          onDelete={() => {}}
        />
      )}
      {openTask && (
        <TaskDialog
          key={openTask.id}
          task={openTask}
          members={sampleMembers}
          canDelete
          onClose={() => setOpenId(null)}
          onCreate={async () => {}}
          onEdit={async ({ status, ...changes }) => {
            setTasks((all) => all.map((t) => (t.id === openTask.id ? { ...t, ...changes } : t)));
            if (status) moveToTop(openTask.id, status);
          }}
          onDelete={() => setTasks((all) => all.filter((t) => t.id !== openTask.id))}
        />
      )}
    </>
  );
}

/** Only a picture of the app's sidebar: the other pages aren't part of the demo. */
function DemoSidebar() {
  return (
    <div aria-hidden className="hidden w-52 shrink-0 flex-col gap-5 border-r bg-muted/40 p-3 text-sm xl:flex">
      <div className="flex items-center gap-2.5 p-1.5 font-medium">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">B</span>
        Bögrebolt
      </div>
      {[[homeNav], workspaceNav, manageNav].map((items, i) => (
        <div key={i} className="grid gap-0.5">
          {items.map(({ to, label, icon: Icon }) => {
            const active = to === "/$orgSlug/tasks";
            return (
              <span key={to} className={cn("flex items-center gap-2.5 rounded-md px-2 py-1.5 text-muted-foreground", active && "bg-accent font-medium text-foreground")}>
                <Icon className={cn("size-4", active && "text-brand")} /> {label}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
