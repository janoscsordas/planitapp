import type { SyntheticEvent } from "react";
import { ChevronDownIcon } from "lucide-react";
import { TASK_STATUSES, TASK_STATUS_LABELS, type Task, type TaskStatus } from "@planit/shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const dots: Record<TaskStatus, string> = {
  todo: "bg-muted-foreground/50",
  in_progress: "bg-blue-500",
  review: "bg-amber-500",
  done: "bg-brand",
};

export function StatusDot({ status }: { status: TaskStatus }) {
  return <span className={cn("size-2 shrink-0 rounded-full", dots[status])} aria-hidden />;
}

const stop = (e: SyntheticEvent) => e.stopPropagation();

/** Changes a task's status in place. Usable inside clickable and draggable parents: they don't see its events. */
export function StatusMenu({ task, onChange }: { task: Task; onChange: (status: TaskStatus) => void }) {
  const label = TASK_STATUS_LABELS[task.status];
  return (
    <span onClick={stop} onMouseDown={stop} onTouchStart={stop} onKeyDown={stop}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="gap-2 font-normal" aria-label={`Állapot: ${label}. Módosítás`}>
            <StatusDot status={task.status} />
            {label}
            <ChevronDownIcon className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup value={task.status} onValueChange={(status) => status !== task.status && onChange(status as TaskStatus)}>
            {TASK_STATUSES.map((status) => (
              <DropdownMenuRadioItem key={status} value={status}>
                {TASK_STATUS_LABELS[status]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
