import { memo, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { PlusIcon } from "lucide-react";
import { TASK_STATUSES, TASK_STATUS_LABELS, type MoveTaskInput, type Task, type TaskStatus } from "@planit/shared";
import { useElementWidth } from "@/hooks/use-element-width";
import { inColumn } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { LoadMore, TASKS_PER_STEP } from "./load-more";
import { StatusDot } from "./status-menu";
import { SortableTaskCard, TaskCard } from "./task-card";
import type { TaskMember } from "./task-meta";

/** Below this only one column fits. Same as the grid's 36rem breakpoint. */
const TWO_COLUMNS_MIN_WIDTH = 576;

/** Task ids of each column, in order. */
type Columns = Record<TaskStatus, string[]>;

const isStatus = (id: UniqueIdentifier): id is TaskStatus => (TASK_STATUSES as readonly UniqueIdentifier[]).includes(id);
const columnOf = (columns: Columns, id: UniqueIdentifier) =>
  isStatus(id) ? id : TASK_STATUSES.find((status) => columns[status].includes(String(id)));

/** The card under the pointer, else the column under it. Keyboard moves have no pointer and use the nearest target. */
const collisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (hits.length === 0) return closestCorners(args);
  const card = hits.find((hit) => !isStatus(hit.id));
  return card ? [card] : hits;
};

interface TaskBoardProps {
  tasks: Task[];
  /** Includes those that a filter hides from `tasks`, so cards can be placed relative to them. */
  allTasks?: Task[];
  members: TaskMember[];
  onOpen: (id: string) => void;
  onAdd: (status: TaskStatus) => void;
  onMove: (id: string, to: MoveTaskInput) => void;
  onStatusChange: (id: string, status: TaskStatus) => void;
}

export const TaskBoard = memo(function TaskBoard({ tasks, allTasks = tasks, members, onOpen, onAdd, onMove, onStatusChange }: TaskBoardProps) {
  const [ref, width] = useElementWidth();
  const narrow = width !== undefined && width < TWO_COLUMNS_MIN_WIDTH;
  const [selected, setSelected] = useState<TaskStatus>("todo"); // the one column shown when narrow
  const [activeId, setActiveId] = useState<string | null>(null);
  // While dragging, the arrangement on screen differs from the saved one.
  const [draft, setDraft] = useState<Columns | null>(null);
  // Long columns show only their first tasks until they're scrolled.
  const [limits, setLimits] = useState(() => Object.fromEntries(TASK_STATUSES.map((s) => [s, TASKS_PER_STEP])) as Record<TaskStatus, number>);

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const saved = useMemo(
    () => Object.fromEntries(TASK_STATUSES.map((status) => [status, inColumn(tasks, status).map((t) => t.id)])) as Columns,
    [tasks],
  );
  const columns = draft ?? saved;
  const activeTask = activeId ? byId.get(activeId) : undefined;
  /** How many of a column's tasks are on screen. The dragged one has to be, wherever it is. */
  const shownCount = (status: TaskStatus) =>
    Math.min(columns[status].length, Math.max(limits[status], activeId ? columns[status].indexOf(activeId) + 1 : 0));

  // After a drop the draft stays up until the (optimistically) saved order has caught up, to avoid a flash of the old one.
  useEffect(() => {
    if (!activeId) setDraft(null);
  }, [saved]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Press and hold, so that swiping still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const id = String(active.id);
    const from = columnOf(columns, id);
    const to = columnOf(columns, over.id);
    if (!from || !to || from === to) return; // inside a column, the sortable list shows the new order by itself
    const target = columns[to];
    const below = active.rect.current.translated && active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
    const index = isStatus(over.id) ? shownCount(to) : target.indexOf(String(over.id)) + (below ? 1 : 0);
    setDraft({ ...columns, [from]: columns[from].filter((t) => t !== id), [to]: target.toSpliced(index, 0, id) });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const id = String(active.id);
    const status = over ? columnOf(columns, id) : undefined;
    setActiveId(null);
    if (!over || !status || !byId.has(id)) return setDraft(null);

    const from = columns[status].indexOf(id);
    const to = isStatus(over.id) ? shownCount(status) - 1 : columns[status].indexOf(String(over.id));
    const order = to === -1 ? columns[status] : arrayMove(columns[status], from, to);
    if (order.join() === saved[status].join()) return setDraft(null);

    setDraft({ ...columns, [status]: order });
    const index = order.indexOf(id);
    onMove(id, { status, beforeId: order[index + 1] ?? taskAfter(status, order[index - 1], id) });
  }

  /** What follows the last card of a filtered column, so that a card dropped there lands next to it and not at the very end. */
  function taskAfter(status: TaskStatus, previousId: string | undefined, movedId: string) {
    const column = inColumn(allTasks, status).filter((t) => t.id !== movedId);
    const index = column.findIndex((t) => t.id === previousId);
    return index === -1 ? null : (column[index + 1]?.id ?? null);
  }

  const title = (id: UniqueIdentifier) => byId.get(String(id))?.title ?? "";
  const place = (id: UniqueIdentifier) => {
    const status = columnOf(columns, id);
    return status ? TASK_STATUS_LABELS[status] : "";
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Felvetted ezt a feladatot: ${title(active.id)}.`,
    onDragOver: ({ over }) => (over ? `Jelenlegi oszlop: ${place(over.id)}.` : "Nincs oszlop felett."),
    onDragEnd: ({ active, over }) => (over ? `${title(active.id)} áthelyezve. Oszlop: ${place(over.id)}.` : "Az áthelyezés megszakítva."),
    onDragCancel: () => "Az áthelyezés megszakítva.",
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: "Enter: megnyitás. Szóköz: felvétel, majd a nyílbillentyűkkel mozgathatod. Szóköz: lerakás, Escape: mégse.",
        },
      }}
      onDragStart={({ active }) => {
        setActiveId(String(active.id));
        setDraft(saved);
      }}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setDraft(null);
      }}
    >
      <div ref={ref} className="@container grid gap-3">
        {narrow && <ColumnTabs columns={columns} selected={selected} onSelect={setSelected} />}
        {/* Sized by the room the board actually has, which depends on the sidebar too. */}
        <div className="grid items-start gap-4 @min-[36rem]:grid-cols-2 @min-[56rem]:grid-cols-4">
          {TASK_STATUSES.filter((status) => !narrow || status === selected).map((status) => {
            const shown = columns[status].slice(0, shownCount(status));
            return (
              <Column key={status} status={status} ids={shown} total={columns[status].length} narrow={narrow} onAdd={() => onAdd(status)}>
                {shown.map((id) => {
                  const task = byId.get(id); // may have been deleted by someone else mid-drag
                  if (!task) return null;
                  return (
                    <SortableTaskCard
                      key={id}
                      task={task}
                      members={members}
                      onOpen={onOpen}
                      // With one column on screen there's nowhere to drag it to.
                      onStatusChange={narrow ? onStatusChange : undefined}
                    />
                  );
                })}
                {shown.length < columns[status].length && (
                  <LoadMore
                    key={limits[status]}
                    onReach={() => setLimits((current) => ({ ...current, [status]: current[status] + TASKS_PER_STEP }))}
                  />
                )}
              </Column>
            );
          })}
        </div>
      </div>
      <DragOverlay>
        {activeTask && <TaskCard task={activeTask} members={members} className="cursor-grabbing border-ring/50 shadow-lg" />}
      </DragOverlay>
    </DndContext>
  );
});

interface ColumnTabsProps {
  columns: Columns;
  selected: TaskStatus;
  onSelect: (status: TaskStatus) => void;
}

function ColumnTabs({ columns, selected, onSelect }: ColumnTabsProps) {
  return (
    <div role="group" aria-label="Oszlop kiválasztása" className="grid grid-cols-4 gap-1 rounded-xl border bg-muted/40 p-1">
      {TASK_STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          aria-pressed={status === selected}
          onClick={() => onSelect(status)}
          className={cn(
            "grid min-w-0 justify-items-center gap-1 rounded-lg border border-transparent px-0.5 py-2 text-xs text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            status === selected && "border-border bg-card font-medium text-foreground shadow-xs",
          )}
        >
          <span className="flex items-center gap-1.5">
            <StatusDot status={status} />
            {columns[status].length}
          </span>
          <span className="max-w-full truncate">{TASK_STATUS_LABELS[status]}</span>
        </button>
      ))}
    </div>
  );
}

interface ColumnProps {
  status: TaskStatus;
  /** The tasks shown, which may not be all of them. */
  ids: string[];
  total: number;
  narrow: boolean;
  onAdd: () => void;
  children: React.ReactNode;
}

function Column({ status, ids, total, narrow, onAdd, children }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const label = TASK_STATUS_LABELS[status];
  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={cn(
        "flex min-w-0 flex-col rounded-xl border bg-muted/40 transition-colors",
        // Long columns scroll by themselves instead of pushing the others out of reach. Alone, the page can scroll.
        narrow ? "min-h-64" : "max-h-[max(16rem,calc((100svh-16rem)/2))] min-h-64 self-stretch @min-[56rem]:max-h-[max(16rem,calc(100svh-15rem))]",
        isOver && "border-brand/50",
      )}
    >
      <header className="flex items-center gap-2 py-2 pr-2 pl-3">
        <StatusDot status={status} />
        <h2 className="text-sm font-medium">{label}</h2>
        <span className="text-xs text-muted-foreground">{total}</span>
        <Button variant="ghost" size="icon-sm" className="ml-auto text-muted-foreground" aria-label={`Új feladat ide: ${label}`} onClick={onAdd}>
          <PlusIcon />
        </Button>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto px-2 pt-1 pb-2">
          {children}
          {ids.length === 0 && (
            <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Nincs feladat</p>
          )}
        </div>
      </SortableContext>
    </section>
  );
}
