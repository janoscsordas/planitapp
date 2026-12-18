import { useState } from "react";
import { PlusIcon, SmileIcon } from "lucide-react";
import type { Reaction } from "@planit/shared";
import { useActiveOrg } from "@/lib/org";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UserAvatar } from "@/components/user-avatar";
import { AllEmojis } from "./emoji-button";

const QUICK = [
  { emoji: "❤️", label: "Szív" },
  { emoji: "😆", label: "Nevetés" },
  { emoji: "😮", label: "Meglepődés" },
  { emoji: "😢", label: "Szomorúság" },
  { emoji: "😠", label: "Düh" },
  { emoji: "👍", label: "Tetszik" },
];
/** Different emojis shown on the bubble. The rest are in the dialog. */
const MAX_SHOWN = 3;

interface ReactionButtonProps {
  /** What the user has reacted with. */
  selected?: string;
  onPick: (emoji: string) => void;
  className?: string;
}

/** Opens a row of the usual emojis, and the rest behind a plus sign. */
export function ReactionButton({ selected, onPick, className }: ReactionButtonProps) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  // One picked from the full list gets a place in the row, so it can be seen and taken back.
  const row = !selected || QUICK.some((q) => q.emoji === selected) ? QUICK : [...QUICK, { emoji: selected, label: selected }];

  function pick(emoji: string) {
    onPick(emoji);
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(open) => {
        setOpen(open);
        if (open) setShowAll(false);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-xs" className={cn("rounded-full text-muted-foreground", className)} aria-label="Reagálás">
          <SmileIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        sideOffset={6}
        collisionPadding={8}
        aria-label="Reakció választása"
        className={cn("w-fit", showAll ? "overflow-hidden p-0" : "flex items-center gap-0.5 rounded-full p-1")}
      >
        {showAll ? (
          <AllEmojis onPick={pick} autoFocus />
        ) : (
          <>
            {row.map(({ emoji, label }, i) => (
              <button
                key={emoji}
                type="button"
                aria-label={label}
                aria-pressed={emoji === selected}
                onClick={() => pick(emoji)}
                style={{ animationDelay: `${i * 25}ms` }}
                className={cn(
                  "group/emoji flex size-10 items-center justify-center rounded-full text-[1.75rem] leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  "motion-safe:animate-in motion-safe:fill-mode-backwards motion-safe:zoom-in-50 motion-safe:slide-in-from-bottom-3",
                  emoji === selected && "bg-accent",
                )}
              >
                <span className="transition-transform motion-safe:group-hover/emoji:-translate-y-1 motion-safe:group-hover/emoji:scale-125">{emoji}</span>
              </button>
            ))}
            <Button variant="secondary" size="icon-sm" className="mx-1 rounded-full" aria-label="Több emoji" onClick={() => setShowAll(true)}>
              <PlusIcon />
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** The most used first. */
function countEmojis(reactions: Reaction[]): [emoji: string, count: number][] {
  const counts = new Map<string, number>();
  for (const { emoji } of reactions) counts.set(emoji, (counts.get(emoji) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

interface ReactionsProps {
  reactions: Reaction[];
  /** Takes back the user's own. */
  onRemove: () => void;
}

/** Hangs on the bottom corner of the bubble it's in, without adding to its height. Opens the list of who reacted. */
export function Reactions({ reactions, onRemove }: ReactionsProps) {
  const { org, session } = useActiveOrg();
  const [filter, setFilter] = useState<string | null>(null);

  const counts = countEmojis(reactions);
  // The last one of the chosen emoji may have been taken back.
  const active = counts.some(([emoji]) => emoji === filter) ? filter : null;
  // Members have up-to-date names and pictures.
  const people = reactions.map(({ user, emoji }) => ({ ...(org.members.find((m) => m.userId === user.id)?.user ?? user), id: user.id, emoji }));

  const tabs: [emoji: string | null, count: number][] = [[null, reactions.length], ...counts];

  return (
    <Dialog onOpenChange={(open) => open && setFilter(null)}>
      <DialogTrigger asChild>
        <button
          type="button"
          title={people.map((p) => `${p.emoji} ${p.name}`).join("\n")}
          aria-label={`Reakciók: ${counts.map(([emoji, count]) => `${emoji} ${count}`).join(", ")}`}
          className="relative z-10 -mt-3 -mb-4 flex h-6 shrink-0 items-center gap-0.5 self-end rounded-full border bg-popover px-1.5 text-sm leading-none shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          {counts.slice(0, MAX_SHOWN).map(([emoji]) => (
            <span key={emoji}>{emoji}</span>
          ))}
          {reactions.length > 1 && <span className="ml-0.5 text-xs text-muted-foreground tabular-nums">{reactions.length}</span>}
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Reakciók</DialogTitle>
          <DialogDescription className="sr-only">Ki mivel reagált erre az üzenetre</DialogDescription>
        </DialogHeader>
        <div className="-mx-2 flex flex-wrap gap-1">
          {tabs.map(([emoji, count]) => (
            <Button
              key={emoji ?? "all"}
              variant={emoji === active ? "secondary" : "ghost"}
              size="sm"
              className="rounded-full"
              aria-pressed={emoji === active}
              onClick={() => setFilter(emoji)}
            >
              {emoji ?? "Mind"} <span className="tabular-nums">{count}</span>
            </Button>
          ))}
        </div>
        <ul className="-mx-2 h-64 overflow-y-auto">
          {people
            .filter((p) => !active || p.emoji === active)
            .map((p) => {
              const own = p.id === session.user.id;
              const content = (
                <>
                  <UserAvatar name={p.name} image={p.image} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    {own && <span className="block text-xs text-muted-foreground">Kattints az eltávolításhoz</span>}
                  </span>
                  <span className="text-2xl leading-none">{p.emoji}</span>
                </>
              );
              const row = "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left";
              return (
                <li key={p.id}>
                  {own ? (
                    <button type="button" onClick={onRemove} className={cn(row, "outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset")}>
                      {content}
                    </button>
                  ) : (
                    <div className={row}>{content}</div>
                  )}
                </li>
              );
            })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
