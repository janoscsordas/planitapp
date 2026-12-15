import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MENTION_SIGNS, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS, type Mention } from "@planit/shared";
import { formatDay } from "@/lib/dates";
import { useActiveOrg } from "@/lib/org";
import { tasksQuery } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { StatusDot } from "@/components/tasks/status-menu";

const chip = "rounded-md bg-background/80 px-1.5 py-0.5 font-medium text-foreground box-decoration-clone";

export function MentionChip({ mention }: { mention: Mention }) {
  return mention.type === "user" ? <UserMention mention={mention} /> : <TaskMention mention={mention} />;
}

function UserMention({ mention }: { mention: Mention }) {
  const { org, session } = useActiveOrg();
  const name = org.members.find((m) => m.userId === mention.id)?.user.name ?? mention.label;
  return (
    <span className={cn("font-semibold", mention.id === session.user.id && [chip, "bg-brand text-background"])}>
      {MENTION_SIGNS.user}
      {name}
    </span>
  );
}

/** Shows the task as it is now, and opens it. Only its old title when it's been deleted, or was finished long ago. */
function TaskMention({ mention }: { mention: Mention }) {
  const { org } = useActiveOrg();
  const { data: task } = useQuery({ ...tasksQuery(org.id), select: (tasks) => tasks.find((t) => t.id === mention.id) });
  if (!task) {
    return (
      <span className={chip}>
        {MENTION_SIGNS.task}
        {mention.label}
      </span>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to="/$orgSlug/tasks"
          params={{ orgSlug: org.slug }}
          search={{ task: task.id }}
         
          className={cn(chip, "outline-none hover:bg-background hover:underline focus-visible:ring-2 focus-visible:ring-ring")}
        >
          <span className="mr-1 inline-flex align-middle">
            <StatusDot status={task.status} />
          </span>
          <span className={cn(task.status === "done" && "line-through")}>{task.title}</span>
        </Link>
      </TooltipTrigger>
      <TooltipContent>
        {[TASK_STATUS_LABELS[task.status], TASK_PRIORITY_LABELS[task.priority], task.dueDate && formatDay(task.dueDate)].filter(Boolean).join(" · ")}
      </TooltipContent>
    </Tooltip>
  );
}
