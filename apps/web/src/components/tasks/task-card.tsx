import { memo, type ComponentProps, type ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Task, TaskStatus } from "@planit/shared";
import { cn } from "@/lib/utils";
import { StatusMenu } from "./status-menu";
import { AssigneeAvatars, DueDateLabel, PriorityLabel, type TaskMember } from "./task-meta";

interface TaskCardProps {
  task: Task;
  members: TaskMember[];
  /** Extra controls under the details. */
  footer?: ReactNode;
}

/** What a task looks like, also used for the copy that follows the pointer while dragging. */
export function TaskCard({ task, members, footer, className, ...props }: TaskCardProps & ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "grid cursor-pointer gap-2.5 rounded-lg border bg-card p-3 text-left shadow-xs transition-colors outline-none select-none hover:border-ring/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    >
      <TaskDetails task={task} members={members} />
      {footer}
    </div>
  );
}

/** Memoized, because dragging re-renders every card on the board. */
const TaskDetails = memo(function TaskDetails({ task, members }: Pick<TaskCardProps, "task" | "members">) {
  return (
    <>
      <p className={cn("text-sm leading-snug font-medium wrap-anywhere", task.status === "done" && "text-muted-foreground line-through")}>
        {task.title}
      </p>
      {task.description && <p className="line-clamp-2 text-xs text-muted-foreground wrap-anywhere">{task.description}</p>}
      <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
        <PriorityLabel priority={task.priority} />
        <DueDateLabel task={task} />
        <div className="ml-auto">
          <AssigneeAvatars members={members.filter((m) => task.assigneeIds.includes(m.id))} />
        </div>
      </div>
    </>
  );
});

interface SortableTaskCardProps {
  task: Task;
  members: TaskMember[];
  onOpen: (id: string) => void;
  /** Adds a menu for changing the status. */
  onStatusChange?: (id: string, status: TaskStatus) => void;
}

/** Space picks the card up for moving with the keyboard, Enter or a click opens it. */
export const SortableTaskCard = memo(function SortableTaskCard({ task, members, onOpen, onStatusChange }: SortableTaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <TaskCard
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("touch-manipulation", isDragging && "opacity-40")}
      {...attributes}
      aria-roledescription="áthelyezhető feladat"
      {...listeners}
      onClick={() => onOpen(task.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen(task.id);
        else listeners?.onKeyDown?.(e);
      }}
      task={task}
      members={members}
      footer={onStatusChange && <StatusMenu task={task} onChange={(status) => onStatusChange(task.id, status)} />}
    />
  );
});
