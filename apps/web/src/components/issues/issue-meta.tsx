import type { ComponentProps } from "react";
import { CircleCheckIcon, CircleDotIcon } from "lucide-react";
import { ISSUE_STATUS_LABELS, type IssueStatus } from "@planit/shared";
import { labelColor } from "@/lib/issues";
import { cn } from "@/lib/utils";

const statusStyles: Record<IssueStatus, { icon: typeof CircleDotIcon; className: string }> = {
  open: { icon: CircleDotIcon, className: "text-brand" },
  closed: { icon: CircleCheckIcon, className: "text-violet-600 dark:text-violet-400" },
};

export function IssueStatusIcon({ status, className }: { status: IssueStatus; className?: string }) {
  const { icon: Icon, className: color } = statusStyles[status];
  return <Icon aria-label={ISSUE_STATUS_LABELS[status]} className={cn("size-4 shrink-0", color, className)} />;
}

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  const { icon: Icon } = statusStyles[status];
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-white",
        status === "open" ? "bg-brand text-background" : "bg-violet-600 dark:bg-violet-500",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {ISSUE_STATUS_LABELS[status]}
    </span>
  );
}

/** A colored chip. Pass `onClick` to make it a button, e.g. for filtering by it. `children` go after the text. */
export function IssueLabel({ label, className, onClick, children, ...props }: { label: string } & ComponentProps<"button">) {
  const Comp = onClick ? "button" : "span";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "inline-flex h-5 max-w-48 shrink-0 items-center gap-0.5 truncate rounded-full border px-2 text-xs leading-none font-medium",
        "border-(--label)/40 bg-(--label)/12 text-(--label)",
        onClick && "outline-none hover:bg-(--label)/22 focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      style={{ ["--label" as string]: labelColor(label) }}
      {...props}
    >
      <span className="truncate">{label}</span>
      {children}
    </Comp>
  );
}
