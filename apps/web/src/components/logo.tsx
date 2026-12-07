import { SquareKanbanIcon } from "lucide-react";

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <SquareKanbanIcon className="size-5 text-brand" aria-hidden />
      PlanitApp
    </span>
  );
}
