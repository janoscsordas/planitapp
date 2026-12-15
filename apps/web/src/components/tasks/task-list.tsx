import { memo, useMemo, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskStatus } from "@planit/shared";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadMore, TASKS_PER_STEP } from "./load-more";
import { StatusMenu } from "./status-menu";
import { AssigneeAvatars, DueDateLabel, PriorityLabel, type TaskMember } from "./task-meta";

const sortLabels = { title: "Feladat", status: "Állapot", priority: "Prioritás", dueDate: "Határidő" } as const;
type SortKey = keyof typeof sortLabels;

const collator = new Intl.Collator("hu", { numeric: true });

/** Ascending. Priority ascends from the most urgent one. */
const compare: Record<SortKey, (a: Task, b: Task) => number> = {
  title: (a, b) => collator.compare(a.title, b.title),
  status: (a, b) => TASK_STATUSES.indexOf(a.status) - TASK_STATUSES.indexOf(b.status) || a.position - b.position,
  priority: (a, b) => TASK_PRIORITIES.indexOf(b.priority) - TASK_PRIORITIES.indexOf(a.priority),
  dueDate: (a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""),
};

function sortTasks(tasks: Task[], key: SortKey, descending: boolean) {
  return tasks.toSorted((a, b) => {
    // Whichever way it's sorted, finished tasks and those without a due date don't belong on top.
    if (key !== "status" && (a.status === "done") !== (b.status === "done")) return a.status === "done" ? 1 : -1;
    if (key === "dueDate" && !a.dueDate !== !b.dueDate) return a.dueDate ? -1 : 1;
    return (descending ? -1 : 1) * compare[key](a, b) || collator.compare(a.title, b.title) || (a.id < b.id ? -1 : 1);
  });
}

interface TaskListProps {
  tasks: Task[];
  members: TaskMember[];
  onOpen: (id: string) => void;
  onStatusChange: (id: string, status: TaskStatus) => void;
}

/** When there's little room, each task's details move under its name. */
export const TaskList = memo(function TaskList({ tasks, members, onOpen, onStatusChange }: TaskListProps) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: "dueDate", descending: false });
  const sorted = useMemo(() => sortTasks(tasks, sort.key, sort.descending), [tasks, sort]);
  const [limit, setLimit] = useState(TASKS_PER_STEP);
  const shown = sorted.slice(0, limit);

  const header = (key: SortKey, className?: string) => {
    const active = sort.key === key;
    const Icon = active && sort.descending ? ArrowDownIcon : ArrowUpIcon;
    return (
      <TableHead className={className} aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          onClick={() => setSort({ key, descending: active && !sort.descending })}
        >
          {sortLabels[key]}
          <Icon className={cn("size-3.5", !active && "invisible")} aria-hidden />
        </button>
      </TableHead>
    );
  };

  return (
    <div className="@container grid gap-3">
      <Select value={sort.key} onValueChange={(key) => setSort({ key: key as SortKey, descending: false })}>
        <SelectTrigger aria-label="Rendezés" className="w-full @2xl:hidden">
          <span className="text-muted-foreground">Rendezés:</span>
          <span className="mr-auto">
            <SelectValue />
          </span>
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(sortLabels) as SortKey[]).map((key) => (
            <SelectItem key={key} value={key}>
              {sortLabels[key]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader className="@max-2xl:sr-only">
            <TableRow className="hover:bg-transparent">
              {header("title", "pl-4")}
              {header("status")}
              {header("priority", "@max-2xl:hidden")}
              {header("dueDate", "@max-2xl:hidden")}
              <TableHead className="pr-4 @max-2xl:hidden">Felelősök</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((task) => (
              <TaskRow key={task.id} task={task} members={members} onOpen={onOpen} onStatusChange={onStatusChange} />
            ))}
          </TableBody>
        </Table>
        {sorted.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nincs feladat</p>}
      </div>
      {shown.length < sorted.length && <LoadMore key={limit} onReach={() => setLimit((current) => current + TASKS_PER_STEP)} />}
    </div>
  );
});

/** Memoized, so showing more tasks or sorting doesn't re-render the ones already there. */
const TaskRow = memo(function TaskRow({ task, members, onOpen, onStatusChange }: Omit<TaskListProps, "tasks"> & { task: Task }) {
  const assignees = <AssigneeAvatars members={members.filter((m) => task.assigneeIds.includes(m.id))} />;
  return (
    <TableRow className="cursor-pointer" onClick={() => onOpen(task.id)}>
      <TableCell className="w-full py-2.5 pl-4 whitespace-normal">
        <button
          type="button"
          className={cn(
            "cursor-pointer rounded-sm text-left font-medium outline-none wrap-anywhere focus-visible:ring-[3px] focus-visible:ring-ring/50",
            task.status === "done" && "text-muted-foreground line-through",
          )}
        >
          {task.title}
        </button>
        <div className="mt-1.5 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 @2xl:hidden">
          <PriorityLabel priority={task.priority} />
          <DueDateLabel task={task} />
          {assignees}
        </div>
      </TableCell>
      <TableCell className="@max-2xl:pr-3 @max-2xl:align-top">
        <StatusMenu task={task} onChange={(status) => onStatusChange(task.id, status)} />
      </TableCell>
      <TableCell className="@max-2xl:hidden">
        <PriorityLabel priority={task.priority} />
      </TableCell>
      <TableCell className="@max-2xl:hidden">
        <DueDateLabel task={task} />
      </TableCell>
      <TableCell className="pr-4 @max-2xl:hidden">{assignees}</TableCell>
    </TableRow>
  );
});
