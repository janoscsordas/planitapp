import type { ReactNode } from "react";

/** Heading, body and footer of a page inside the auth layout. */
export function AuthPage({ title, description, footer, children }: { title: string; description?: ReactNode; footer?: ReactNode; children?: ReactNode }) {
  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <h1 className="text-2xl font-medium tracking-tight lg:text-3xl">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="grid gap-5">{children}</div>}
      {footer && <p className="text-center text-sm text-muted-foreground">{footer}</p>}
    </div>
  );
}

/** Shared styling for inline text links. */
export const textLink = "text-foreground underline underline-offset-4 transition-colors hover:text-brand";
