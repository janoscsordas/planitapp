import { memo, useState } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { splitMentions, type Message as ChatMessageData } from "@planit/shared";
import { useMessageMutations } from "@/lib/messages";
import { useActiveOrg } from "@/lib/org";
import { cn } from "@/lib/utils";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@/components/ui/message";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { UserAvatar } from "@/components/user-avatar";
import { MentionChip } from "./mention-chip";
import { MessageEditor } from "./message-editor";

interface ChatMessageProps {
  message: ChatMessageData;
  /** Still on its way to the server. */
  sending?: boolean;
  /** The first and the last of those sent by the same person in a row. */
  first: boolean;
  last: boolean;
}

export const ChatMessage = memo(function ChatMessage({ message, sending, first, last }: ChatMessageProps) {
  const { org, session, canManage } = useActiveOrg();
  const { edit, remove } = useMessageMutations(org.id);
  const [editing, setEditing] = useState(false);

  const own = message.author?.id === session.user.id;
  // Members have up-to-date names and pictures.
  const author = org.members.find((m) => m.userId === message.author?.id)?.user ?? message.author;
  const name = author?.name ?? "Törölt felhasználó";
  const mentionsMe = message.mentions.some((m) => m.type === "user" && m.id === session.user.id);
  const sentAt = new Date(message.createdAt);

  return (
    <Message align={own ? "end" : "start"} className={cn(sending && "opacity-60")}>
      <MessageAvatar className={cn(!last && "bg-transparent")}>{last && <UserAvatar name={name} image={author?.image} size="sm" />}</MessageAvatar>
      <MessageContent className="gap-1">
        {first && (
          <MessageHeader className="gap-2 pt-3">
            <span className="truncate">{own ? "Te" : name}</span>
            <time dateTime={message.createdAt} className="shrink-0 font-normal">
              {sentAt.toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" })}
            </time>
          </MessageHeader>
        )}
        {editing ? (
          <div data-slot="message-edit" className="w-full max-w-[80%]">
            <MessageEditor
              message={message}
              onCancel={() => setEditing(false)}
              onSubmit={async ({ body }) => {
                if (body !== message.body) await edit.mutateAsync({ id: message.id, body });
                setEditing(false);
              }}
            />
          </div>
        ) : (
          <div data-slot="message-row" className={cn("group/row flex w-full items-center gap-1", own && "flex-row-reverse")}>
            <Bubble variant={own ? "tinted" : "muted"} align={own ? "end" : "start"}>
              <BubbleContent title={sentAt.toLocaleString("hu-HU")} className={cn("whitespace-pre-wrap", mentionsMe && "border-brand/60")}>
                <MessageText message={message} />
                {message.editedAt && <span className="ml-2 text-xs text-muted-foreground">(szerkesztve)</span>}
              </BubbleContent>
            </Bubble>
            {!sending && (own || canManage) && (
              <div className="flex shrink-0 opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:opacity-100">
                {own && (
                  <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label="Üzenet szerkesztése" onClick={() => setEditing(true)}>
                    <PencilIcon />
                  </Button>
                )}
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
