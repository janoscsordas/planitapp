import type { ReactNode } from "react";
import { CircleAlertIcon, CircleCheckIcon, InfoIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const icons = { error: CircleAlertIcon, success: CircleCheckIcon, info: InfoIcon } as const;

export type Status = { tone: keyof typeof icons; text: string } | null;

export function StatusAlert({ tone = "error", children }: { tone?: keyof typeof icons; children: ReactNode }) {
  const Icon = icons[tone];
  return (
    <Alert
      role={tone === "error" ? "alert" : "status"}
      variant={tone === "error" ? "destructive" : "default"}
      className={cn(tone === "error" && "border-destructive/40 bg-destructive/5", tone === "success" && "border-brand/40 bg-brand/5")}
    >
      <Icon className={cn(tone === "success" && "text-brand")} />
      {/* AlertDescription is a grid: the <p> keeps inline markup on one line. */}
      <AlertDescription className={cn(tone !== "error" && "text-foreground")}>
        <p>{children}</p>
      </AlertDescription>
    </Alert>
  );
}
