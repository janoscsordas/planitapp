import { memo, useState } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { splitMentions, type Message as ChatMessageData } from "@planit/shared";
import { isOnlyEmojis } from "@/lib/emoji";
import { useMessageMutations } from "@/lib/messages";
import { formatTime } from "@/lib/dates";
import { useActiveOrg } from "@/lib/org";
import { cn } from "@/lib/utils";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { UserAvatar } from "@/components/user-avatar";
import { MentionChip } from "./mention-chip";
import { MessageEditor } from "./message-editor";
import { ReactionButton, Reactions } from "./reactions";

interface ChatMessageProps {
  message: ChatMessageData;
  /** Still on its way to the server. */
  sending?: boolean;
  /** The first and the last of those sent by the same person in a row. */
  first: boolean;
  last: boolean;
  /** Only one is edited at a time, and the list has to know which. */
  editing: boolean;
  onEditingChange: (id: string | null) => void;
}

/** Everyone gets a color of their own, as light or dark as the theme's green. */
function authorColor(id = "") {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `oklch(from var(--brand) l 0.1 ${hash % 360})`;
}

export const ChatMessage = memo(function ChatMessage({ message, sending, first, last, editing, onEditingChange }: ChatMessageProps) {
  const { org, session, canManage } = useActiveOrg();
  const { edit, react, remove } = useMessageMutations(org.id);

  const own = message.author?.id === session.user.id;
  // Members have up-to-date names and pictures.
  const author = org.members.find((m) => m.userId === message.author?.id)?.user ?? message.author;
  const name = author?.name ?? "Törölt felhasználó";
  const sentAt = new Date(message.createdAt);
  const [isNew] = useState(() => Date.now() - sentAt.getTime() < 5000); // rather than loaded from the past
  const big = isOnlyEmojis(message.body);

  const me = session.user;
  const myReaction = message.reactions.find((r) => r.user.id === me.id)?.emoji;
  /** The same one again takes it back. */
  const toggleReaction = (emoji: string) =>
    react.mutate({ id: message.id, user: { id: me.id, name: me.name, image: me.image ?? null }, emoji: emoji === myReaction ? null : emoji });

  return (
    <Message
      align={own ? "end" : "start"}
      className={cn(
        "transition-opacity",
        sending && "opacity-60",
        message.reactions.length > 0 && !editing && "mb-4", // they hang below the bubble
        isNew && "motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2",
      )}
      style={{ ["--author" as string]: authorColor(message.author?.id) }}
    >
      {!own && (
        <MessageAvatar className={cn(!last && "bg-transparent")}>
          {last && (
            <UserAvatar name={name} image={author?.image} size="sm" className="*:data-[slot=avatar-fallback]:bg-(--author) *:data-[slot=avatar-fallback]:text-background" />
          )}
        </MessageAvatar>
      )}
      <MessageContent className={cn("gap-0", own && first && "pt-2")}>
        {first && !own && <MessageHeader className="px-3! pt-2 pb-0.5 font-normal">{name}</MessageHeader>}
        {editing ? (
          <div data-slot="message-edit" className="w-full max-w-[80%] p-1">
            <MessageEditor
              message={message}
              onCancel={() => onEditingChange(null)}
              onSubmit={async ({ body }) => {
                if (body !== message.body) await edit.mutateAsync({ id: message.id, body });
                onEditingChange(null);
              }}
            />
          </div>
        ) : (
          <div data-slot="message-row" className={cn("group/row flex w-full items-center gap-1", own && "flex-row-reverse")}>
            <Bubble className="max-w-[min(80%,34rem)]" variant={big ? "ghost" : own ? "default" : "muted"} align={own ? "end" : "start"}>
              <BubbleContent
                title={sentAt.toLocaleString("hu-HU")}
                className={cn(
                  "whitespace-pre-wrap",
                  big
                    ? "py-1 text-4xl leading-tight"
                    : [
                        "rounded-[1.125rem] leading-snug",
                        // Messages in a row are joined on the side they're aligned to.
                        own ? [!first && "rounded-tr-sm", !last && "rounded-br-sm"] : [!first && "rounded-tl-sm", !last && "rounded-bl-sm"],
                      ],
                )}
              >
                <MessageText message={message} />
                {message.editedAt && <span className="ml-2 text-xs opacity-65">(szerkesztve)</span>}
              </BubbleContent>
              {message.reactions.length > 0 && <Reactions reactions={message.reactions} onRemove={() => myReaction && toggleReaction(myReaction)} />}
            </Bubble>
            {!sending && (
              <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover/row:opacity-100 group-has-focus-visible/row:opacity-100 has-data-[state=open]:opacity-100 pointer-coarse:opacity-100">
                <ReactionButton selected={myReaction} onPick={toggleReaction} className={cn(own && "order-last")} />
                <time dateTime={message.createdAt} className="px-1.5 text-xs text-muted-foreground pointer-coarse:hidden">
                  {formatTime(message.createdAt)}
                </time>
                {own && (
                  <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label="Üzenet szerkesztése" onClick={() => onEditingChange(message.id)}>
                    <PencilIcon />
                  </Button>
                )}
                {(own || canManage) && (
                  <ConfirmDialog
                    title="Törlöd ezt az üzenetet?"
                    description="Mindenkinél eltűnik, és nem állítható vissza."
                    confirmLabel="Törlés"
                    onConfirm={() => remove.mutate(message.id)}
                    trigger={
                      <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label="Üzenet törlése">
                        <Trash2Icon />
                      </Button>
                    }
                  />
                )}
              </div>
            )}
          </div>
        )}
      </MessageContent>
    </Message>
  );
});

const URL_PATTERN = /(https?:\/\/[^\s<>"]*[^\s<>".,:;!?)\]'])/;

function MessageText({ message }: { message: ChatMessageData }) {
  return splitMentions(message).map((part, i) =>
    typeof part !== "string" ? (
      <MentionChip key={i} mention={part} />
    ) : (
      // Splitting by a pattern with a group puts what it matched at the odd places.
      part.split(URL_PATTERN).map((text, j) =>
        j % 2 === 0 ? (
          text
        ) : (
          <a key={`${i}-${j}`} href={text} target="_blank" rel="noreferrer" className="underline underline-offset-2 wrap-anywhere">
            {text}
          </a>
        ),
      )
    ),
  );
}
