import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Titled panel used across the signed-in pages. Compose with SectionBody / SectionFooter. */
export function SectionCard({ title, description, danger, children }: { title: string; description?: ReactNode; danger?: boolean; children: ReactNode }) {
  return (
    <Card className={cn("gap-0 overflow-hidden py-0 shadow-none", danger && "border-destructive/40")}>
      <CardHeader className="gap-1 border-b px-6 py-4 [.border-b]:pb-4">
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      {children}
    </Card>
  );
}

export function SectionBody({ children }: { children: ReactNode }) {
  return <CardContent className="grid gap-5 p-6">{children}</CardContent>;
}

export function SectionFooter({ children }: { children: ReactNode }) {
  return <CardFooter className="justify-end gap-2 border-t bg-muted/40 px-6 py-3 [.border-t]:pt-3">{children}</CardFooter>;
}
