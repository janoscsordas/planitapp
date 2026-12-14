import { cn } from "@/lib/utils";

/** The background color is under the gradient, so the lighter ones stay opaque where they overlap. */
const shape =
  "absolute rounded-[18%] bg-background bg-linear-to-br inset-shadow-[0_2px_1px] inset-shadow-white/35 shadow-[0_2rem_4rem_-1rem] shadow-brand/45 dark:inset-shadow-white/15 dark:shadow-black/70";

/** Decorative pile of tilted cards. Size and place it with `className`; everything inside is relative to that. */
export function GreenShapes({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute -z-10 aspect-square", className)}>
      <div className={cn(shape, "top-[4%] left-[44%] size-[50%] rotate-12 from-primary/70 to-primary dark:from-primary dark:to-primary/50")} />
      <div className={cn(shape, "top-[26%] left-[4%] size-[56%] -rotate-12 from-primary to-brand dark:from-brand dark:to-primary")} />
      <div className={cn(shape, "top-[46%] left-[48%] size-[46%] rotate-6 from-brand/80 to-brand dark:from-primary dark:to-primary/70")} />
      <div className={cn(shape, "top-[8%] left-[22%] size-[17%] rotate-[24deg] from-brand/80 to-brand dark:from-brand dark:to-brand/60")} />
    </div>
  );
}
