import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { AtSignIcon, HashIcon, SendHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { MESSAGE_MAX_LENGTH, MENTION_SIGNS, type Mention, type Message } from "@planit/shared";
import { findMentionQuery, mentionText, searchByName, toEditorText, toMessageBody, type MentionQuery } from "@/lib/mentions";
import { useActiveOrg } from "@/lib/org";
import { tasksQuery } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { StatusDot } from "@/components/tasks/status-menu";
import { UserAvatar } from "@/components/user-avatar";
import { EmojiButton } from "./emoji-button";

const MAX_SUGGESTIONS = 8;

interface MessageEditorProps {
  /** The message to edit, or none for a new one. */
  message?: Pick<Message, "body" | "mentions">;
  /** Shows its own errors. When it rejects, the text comes back, unless something else has been typed since. */
  onSubmit: (content: { body: string; mentions: Mention[] }) => Promise<unknown>;
  onCancel?: () => void;
}

/** Enter sends, Shift+Enter starts a new line. Typing @ or # offers people or tasks to mention. */
export function MessageEditor({ message, onSubmit, onCancel }: MessageEditorProps) {
  const [initial] = useState(() => (message ? toEditorText(message) : { text: "", picked: [] }));
  const [text, setText] = useState(initial.text);
  const [picked, setPicked] = useState<Mention[]>(initial.picked);
  const [query, setQuery] = useState<MentionQuery | null>(null);
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<number | null>(null); // the sign whose suggestions were closed with Escape
  const textarea = useRef<HTMLTextAreaElement>(null);
  const listId = useId();

  const suggestions = useSuggestions(query);
  const suggesting = !!query && query.start !== closedAt && suggestions.length > 0;
  const selected = Math.min(active, suggestions.length - 1);

  useLayoutEffect(() => {
    if (!message) return;
    textarea.current!.focus();
    textarea.current!.setSelectionRange(text.length, text.length);
  }, []);

  /** After anything that changes the text or moves the caret. */
  function sync(mentions = picked) {
    const { value, selectionStart, selectionEnd } = textarea.current!;
    const next = selectionStart === selectionEnd ? findMentionQuery(value, selectionStart, mentions) : null;
    setText(value);
    if (next?.start !== query?.start || next?.text !== query?.text) setActive(0);
    if (!next) setClosedAt(null);
    setQuery(next);
  }

  function pick(mention: Mention) {
    const el = textarea.current!;
    const end = el.selectionStart;
    const space = /^\s/.test(el.value.slice(end)) ? "" : " ";
    el.setRangeText(mentionText(mention) + space, query!.start, end, "end");
    const mentions = [...picked, mention];
    setPicked(mentions);
    sync(mentions);
  }

  /** For those who don't know about the signs. */
  function startMention(type: Mention["type"]) {
    const el = textarea.current!;
    el.focus();
    const before = el.value.slice(0, el.selectionStart);
    el.setRangeText((/(^|[\s(])$/.test(before) ? "" : " ") + MENTION_SIGNS[type], el.selectionStart, el.selectionEnd, "end");
    setClosedAt(null);
    sync();
  }

  function insertEmoji(emoji: string) {
    const el = textarea.current!;
    el.setRangeText(emoji, el.selectionStart, el.selectionEnd, "end");
    sync();
  }

  function submit() {
    const content = toMessageBody(text, picked);
    if (!content.body) return;
    if (content.body.length > MESSAGE_MAX_LENGTH) {
      toast.error(`Az üzenet túl hosszú: legfeljebb ${MESSAGE_MAX_LENGTH} karakter lehet`);
      return;
    }
    setQuery(null);
    if (message) return void onSubmit(content).catch(() => {}); // stays as it is until it's saved
    // At once: the same key press can also trigger onSelect, which would put the old text back.
    flushSync(() => {
      setText("");
      setPicked([]);
    });
    onSubmit(content).catch(() => {
      if (textarea.current?.value) return;
      setText(text);
      setPicked(picked);
    });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (suggesting) {
      const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (move) setActive((selected + move + suggestions.length) % suggestions.length);
      else if (e.key === "Enter" || e.key === "Tab") pick(suggestions[selected]!.mention);
      else if (e.key === "Escape") setClosedAt(query.start);
      else return;
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === "Escape" && onCancel) {
      e.preventDefault();
      onCancel();
      // On-screen keyboards have no Shift+Enter, and the button is right there.
    } else if (e.key === "Enter" && !e.shiftKey && !window.matchMedia("(pointer: coarse)").matches) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <Popover open={suggesting} onOpenChange={(open) => !open && query && setClosedAt(query.start)}>
      <div className="flex items-end gap-1">
        {!message && (
          <div className="flex h-10 shrink-0 items-center">
            <InputGroupButton size="icon-sm" className="rounded-full text-brand" aria-label="Tag megemlítése" onClick={() => startMention("user")}>
              <AtSignIcon />
            </InputGroupButton>
            <InputGroupButton size="icon-sm" className="rounded-full text-brand" aria-label="Feladat megemlítése" onClick={() => startMention("task")}>
              <HashIcon />
            </InputGroupButton>
          </div>
        )}
        <PopoverAnchor asChild>
          <InputGroup className="flex-1 items-end rounded-[1.25rem] border-transparent bg-muted shadow-none dark:bg-muted">
            <InputGroupTextarea
              ref={textarea}
              value={text}
              rows={1}
              placeholder={message ? undefined : "Írj üzenetet…"}
              aria-label={message ? "Üzenet szerkesztése" : "Új üzenet"}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggesting}
              aria-controls={suggesting ? listId : undefined}
              aria-activedescendant={suggesting ? `${listId}-${selected}` : undefined}
              className="max-h-48 min-h-10 overflow-y-auto py-2.5 pl-4 leading-5"
              onChange={() => sync()}
              onSelect={() => sync()}
              onKeyDown={onKeyDown}
            />
            <InputGroupAddon align="inline-end" className="h-10 py-0">
              <EmojiButton onPick={insertEmoji} onClose={() => textarea.current?.focus()} />
            </InputGroupAddon>
          </InputGroup>
        </PopoverAnchor>
        {!message && (
          <div className="flex h-10 shrink-0 items-center">
            <InputGroupButton size="icon-sm" className="rounded-full text-brand" aria-label="Küldés" disabled={!text.trim()} onClick={submit}>
              <SendHorizontalIcon className="size-5" />
            </InputGroupButton>
          </div>
        )}
      </div>
      {message && (
        <div className="mt-1.5 flex justify-end gap-2">
          <InputGroupButton size="sm" onClick={onCancel}>
            Mégse
          </InputGroupButton>
          <InputGroupButton size="sm" variant="default" disabled={!text.trim()} onClick={submit}>
            Mentés
          </InputGroupButton>
        </div>
      )}
      <PopoverContent
        side="top"
        align="start"
        className="w-(--radix-popover-trigger-width) max-w-md p-1"
        // The focus stays in the text.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => textarea.current?.contains(e.target as Node) && e.preventDefault()}
      >
        <div id={listId} role="listbox" aria-label={query?.type === "user" ? "Tagok" : "Feladatok"}>
          {suggestions.map(({ mention, icon }, i) => (
            <div
              key={mention.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === selected}
              className={cn("flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm", i === selected && "bg-accent text-accent-foreground")}
              onMouseMove={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(mention)}
            >
              {icon}
              <span className="truncate">{mention.label}</span>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function useSuggestions(query: MentionQuery | null) {
  const { org } = useActiveOrg();
  const { data: tasks = [] } = useQuery(tasksQuery(org.id));
  return useMemo(() => {
    if (!query) return [];
    if (query.type === "user") {
      return searchByName(org.members, (m) => m.user.name, query.text, MAX_SUGGESTIONS).map((m) => ({
        mention: { type: "user", id: m.userId, label: m.user.name } satisfies Mention,
        icon: <UserAvatar name={m.user.name} image={m.user.image} className="size-6 text-[10px]" />,
      }));
    }
    // Unfinished ones first, then what has changed lately.
    const sorted = tasks.toSorted(
      (a, b) => Number(a.status === "done") - Number(b.status === "done") || b.updatedAt.localeCompare(a.updatedAt),
    );
    return searchByName(sorted, (t) => t.title, query.text, MAX_SUGGESTIONS).map((t) => ({
      mention: { type: "task", id: t.id, label: t.title } satisfies Mention,
      icon: <StatusDot status={t.status} />,
    }));
  }, [query, org.members, tasks]);
}
