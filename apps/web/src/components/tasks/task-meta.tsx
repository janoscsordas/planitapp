import { CalendarIcon, ChevronDownIcon, ChevronUpIcon, EqualIcon, FlameIcon } from "lucide-react";
import { TASK_PRIORITY_LABELS, type Task, type TaskPriority } from "@planit/shared";
import { formatDay, today } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/user-avatar";

export interface TaskMember {
  id: string;
  userId: string;
  user: { name: string; image?: string | null };
}

const priorities = {
  low: { icon: ChevronDownIcon, className: "text-muted-foreground" },
  medium: { icon: EqualIcon, className: "text-blue-600 dark:text-blue-400" },
  high: { icon: ChevronUpIcon, className: "text-amber-600 dark:text-amber-400" },
  urgent: { icon: FlameIcon, className: "text-destructive" },
} as const;

export function PriorityLabel({ priority }: { priority: TaskPriority }) {
  const { icon: Icon, className } = priorities[priority];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", className)}>
      <Icon className="size-3.5" aria-hidden />
      {TASK_PRIORITY_LABELS[priority]}
    </span>
  );
}

export function DueDateLabel({ task }: { task: Pick<Task, "dueDate" | "status"> }) {
  if (!task.dueDate) return null;
  const open = task.status !== "done";
  const overdue = open && task.dueDate < today();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs text-muted-foreground",
        overdue && "font-medium text-destructive",
        open && task.dueDate === today() && "font-medium text-amber-600 dark:text-amber-400",
      )}
    >
      <CalendarIcon className="size-3.5" aria-hidden />
      {overdue && <span className="sr-only">Lejárt határidő:</span>}
      {formatDay(task.dueDate)}
    </span>
  );
}

const MAX_AVATARS = 3;

export function AssigneeAvatars({ members, label = "Felelősök" }: { members: TaskMember[]; label?: string }) {
  if (members.length === 0) return null;
  const names = members.map((m) => m.user.name).join(", ");
  return (
    <span className="flex items-center -space-x-1.5" title={names}>
      <span className="sr-only">
        {label}: {names}
      </span>
      {members.slice(0, MAX_AVATARS).map((m) => (
        <UserAvatar key={m.id} name={m.user.name} image={m.user.image} className="size-6 text-[10px] ring-2 ring-card" />
      ))}
      {members.length > MAX_AVATARS && (
        <span aria-hidden className="pl-2.5 text-xs text-muted-foreground">
          +{members.length - MAX_AVATARS}
        </span>
      )}
    </span>
  );
}
