import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDownIcon } from "lucide-react";
import type { Message } from "@planit/shared";
import { formatDay, formatTime, toDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Marker, MarkerContent } from "@/components/ui/marker";
import { Spinner } from "@/components/ui/spinner";
import { ChatMessage } from "./chat-message";

/** Messages of the same person within this time share a name and a picture. */
const GROUP_MINUTES = 5;
/** The time is shown again after a pause this long. Otherwise it's next to the message on hover. */
const TIME_AFTER_MINUTES = 30;

/** Until a message has been on the screen and measured. Most are a single line. */
const ESTIMATED_HEIGHT = 40;
/** Older messages are requested this many before the first one loaded, so they're usually there by the time it's reached. */
const LOAD_AHEAD = 15;
/** This close to the end (in pixels) still counts as being there, and new messages are followed. */
const END_THRESHOLD = 80;
const HIGHLIGHT_MS = 2500;

const minutesBetween = (a: Message, b: Message) => (new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) / 60_000;

interface MessageListProps {
  /** Oldest first. Those still being sent have no `seq` yet (Infinity). */
  messages: Message[];
  hasOlder: boolean;
  loadingOlder: boolean;
  /** Called when getting close to the oldest one, possibly several times. */
  onLoadOlder: () => void;
  /** Scrolls to the message with this `seq` and highlights it. */
  showSeq?: number;
  /** Also called when there's no such message. */
  onShown: () => void;
  /** For the column the messages are in. */
  className?: string;
}

/** Starts at the newest message. Only those on the screen (and a few around them) are in the page. */
export function MessageList({ messages, hasOlder, loadingOlder, onLoadOlder, showSeq, onShown, className }: MessageListProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false); // scrolled to the end
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => viewport.current,
    getItemKey: (i) => messages[i]!.id,
    estimateSize: () => ESTIMATED_HEIGHT,
    initialOffset: () => messages.length * ESTIMATED_HEIGHT,
    overscan: 8,
    gap: 2,
    paddingStart: 32, // room for the spinner
    paddingEnd: 16,
    // What's on the screen stays in place when older messages are added above it.
    anchorTo: "end",
    followOnAppend: true,
    scrollEndThreshold: END_THRESHOLD,
    // The one being edited stays in the page when it's scrolled away, or what's been typed would be lost.
    rangeExtractor: (range) => {
      const indexes = defaultRangeExtractor(range);
      const editing = editingId ? messages.findIndex((m) => m.id === editingId) : -1;
      return editing === -1 || indexes.includes(editing) ? indexes : [...indexes, editing].sort((a, b) => a - b);
    },
  });

  useLayoutEffect(() => virtualizer.scrollToEnd({ onSettled: () => setReady(true) }), []);

  // The on-screen keyboard or a longer text in the editor takes away from the height: keep showing the newest message.
  useEffect(() => {
    const el = viewport.current!;
    let height = el.clientHeight;
    const observer = new ResizeObserver(() => {
      const lost = height - el.clientHeight;
      height = el.clientHeight;
      if (lost > 0 && el.scrollHeight - el.scrollTop - height - lost <= END_THRESHOLD) virtualizer.scrollToEnd();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // New messages are only followed from the end, but people want to see their own from anywhere.
  const last = messages.at(-1)!;
  const sendingId = last.seq === Infinity ? last.id : null;
  useEffect(() => {
    if (sendingId) virtualizer.scrollToEnd();
  }, [sendingId]);

  useEffect(() => {
    if (!ready || showSeq === undefined) return;
    const index = messages.findIndex((m) => m.seq === showSeq);
    if (index !== -1) {
      virtualizer.scrollToIndex(index, { align: "center" });
      setHighlighted(messages[index]!.id);
    }
    onShown();
  }, [ready, showSeq, onShown]);
  useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlighted]);

  const nearStart = ready && (virtualizer.range?.startIndex ?? Infinity) < LOAD_AHEAD;
  useEffect(() => {
    if (nearStart && hasOlder && !loadingOlder) onLoadOlder();
  }, [nearStart, hasOlder, loadingOlder, onLoadOlder]);

  const atEnd = !ready || virtualizer.isAtEnd();

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={viewport}
        role="region"
        aria-label="Üzenetek"
        tabIndex={0}
        className={cn(
          "size-full scroll-fade-b scrollbar-thin scrollbar-gutter-stable overflow-y-auto overscroll-contain outline-none contain-content [overflow-anchor:none]",
          !ready && "invisible",
        )}
      >
        {/* Not read out while scrolling back, when old messages are added to the page. */}
        <div role="log" aria-live={atEnd ? "polite" : "off"} aria-busy={loadingOlder} className={className}>
          <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
            {loadingOlder && <Spinner className="absolute inset-x-0 top-2 mx-auto" />}
            {virtualizer.getVirtualItems().map(({ key, index, start }) => {
              const message = messages[index]!;
              const previous = messages[index - 1];
              const next = messages[index + 1];
              const day = toDay(new Date(message.createdAt));
              // The oldest one loaded may not be the first of its day.
              const newDay = previous ? toDay(new Date(previous.createdAt)) !== day : !hasOlder;
              const showTime = newDay || (!!previous && minutesBetween(previous, message) > TIME_AFTER_MINUTES);
              return (
                <div
                  key={key}
                  ref={virtualizer.measureElement}
                  data-index={index}
                  className={cn("absolute inset-x-0 top-0 rounded-lg transition-colors duration-700", key === highlighted && "bg-brand/15")}
                  style={{ transform: `translateY(${start}px)` }}
                >
                  {showTime && (
                    <Marker className="justify-center pt-6 pb-2 text-xs">
                      <MarkerContent className="font-medium first-letter:uppercase">
                        {formatDay(day)} {formatTime(message.createdAt)}
                      </MarkerContent>
                    </Marker>
                  )}
                  <ChatMessage
                    message={message}
                    sending={message.seq === Infinity}
                    first={showTime || !previous || !isSameGroup(previous, message)}
                    last={!next || !isSameGroup(message, next)}
                    editing={message.id === editingId}
                    onEditingChange={setEditingId}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <Button
        variant="secondary"
        size="icon-sm"
        inert={atEnd}
        className={cn(
          "absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-border bg-background shadow-sm transition-[opacity,translate] duration-200 hover:bg-muted",
          atEnd && "translate-y-full opacity-0",
        )}
        onClick={() => virtualizer.scrollToEnd({ behavior: "smooth" })}
      >
        <ArrowDownIcon />
        <span className="sr-only">Ugrás a legújabb üzenetre</span>
      </Button>
    </div>
  );
}

function isSameGroup(a: Message, b: Message) {
  const [from, to] = [new Date(a.createdAt), new Date(b.createdAt)];
  return !!a.author && a.author.id === b.author?.id && minutesBetween(a, b) < GROUP_MINUTES && toDay(from) === toDay(to);
}
