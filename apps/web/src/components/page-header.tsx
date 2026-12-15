import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useActiveOrg } from "@/lib/org";

const ID = "page-header";

/** The place in the app's top bar (routes/$orgSlug.tsx) that the pages fill with <PageHeader>. */
export function PageHeaderSlot() {
  return <div id={ID} className="flex min-w-0 flex-1 items-center gap-3" />;
}

interface PageHeaderProps {
  title: string;
  /** Shown after the project's name, like "12 feladat". */
  detail?: string;
  /** Shown before the title. */
  children?: ReactNode;
  /** Buttons at the end of the bar. */
  actions?: ReactNode;
}

/** The page's title, in the app's top bar. */
export function PageHeader({ title, detail, children, actions }: PageHeaderProps) {
  const { org } = useActiveOrg();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // Not while rendering: on the first load the top bar isn't in the document yet.
  useLayoutEffect(() => setSlot(document.getElementById(ID)), []);
  if (!slot) return null;
  return createPortal(
    <>
      {children}
      <div className="min-w-0">
        <h1 className="truncate text-sm leading-tight font-semibold">{title}</h1>
        <p className="truncate text-xs text-muted-foreground">
          {org.name}
          {detail && ` · ${detail}`}
        </p>
      </div>
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </>,
    slot,
  );
}
