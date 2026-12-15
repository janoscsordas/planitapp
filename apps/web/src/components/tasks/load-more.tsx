import { useEffect, useRef } from "react";

/** How many tasks a column or the list shows at first, and how many more each time its end comes near. */
export const TASKS_PER_STEP = 50;

/**
 * Goes after the last task shown while there are more. Calls `onReach` once, a bit before it scrolls into view.
 * Give it a `key` that changes with the number of tasks shown, so it fires again if the end is still near.
 */
export function LoadMore({ onReach }: { onReach: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      onReach();
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div aria-hidden className="relative h-px">
      {/* Reaches up over the last tasks: an observer's margin wouldn't apply inside a column that scrolls by itself. */}
      <div ref={ref} className="pointer-events-none absolute bottom-0 h-150 w-px" />
    </div>
  );
}
