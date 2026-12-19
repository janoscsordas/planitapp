import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import type { Message } from "@planit/shared";
import { markRead, messagesQuery, unreadQuery, useMessageMutations, useSendingMessages, type Room } from "@/lib/messages";
import { useActiveOrg } from "@/lib/org";
import { cn } from "@/lib/utils";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Mascot } from "@/components/mascot";
import { PageHeader } from "@/components/page-header";
import { AssigneeAvatars } from "@/components/tasks/task-meta";
import { MessageEditor } from "./message-editor";
import { MessageList } from "./message-list";

/** The messages and the editor line up, and don't get too wide on big screens. */
const column = "mx-auto w-full max-w-4xl px-4";

interface ChatRoomProps {
  /** Jumps to the message with this `seq`, loading everything up to it. */
  showSeq?: number;
  onShown: () => void;
}

/** Fills its parent, which has to have a height. */
export function ChatRoom({ showSeq, onShown }: ChatRoomProps) {
  const { org } = useActiveOrg();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Chat" detail={`${org.members.length} tag`}>
        <AssigneeAvatars label="Tagok" members={org.members} />
      </PageHeader>
      <MessageThread
        room={null}
        showSeq={showSeq}
        onShown={onShown}
        onNewest={useMarkRead}
        empty={
          <>
            <EmptyTitle>
              <h2>Még csend van</h2>
            </EmptyTitle>
            <EmptyDescription>Köszönj be a csapatnak! A @ jellel embereket, a # jellel feladatokat említhetsz meg.</EmptyDescription>
          </>
        }
      />
    </div>
  );
}

interface MessageThreadProps extends ChatRoomProps {
  room: Room;
  /** Title and description for when there are no messages yet. */
  empty: ReactNode;
  /** Instead of the editor, e.g. when nothing more can be said. */
  footer?: ReactNode;
  /** A hook, called with the `seq` of the newest message. */
  onNewest?: (seq: number | undefined) => void;
}

/** The messages of the chat room or of a hibajegy, and the editor. Fills its parent, which has to be a flex column with a height. */
export function MessageThread({ room, showSeq, onShown, empty, footer, onNewest }: MessageThreadProps) {
  const { org, session } = useActiveOrg();
  const { data, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = useSuspenseInfiniteQuery(messagesQuery(org.id, room));
  const { send } = useMessageMutations(org.id, room);
  const sending = useSendingMessages(org.id, room);

  const saved = useMemo(() => data.pages.toReversed().flatMap((page) => page.messages), [data]);
  onNewest?.(saved.at(-1)?.seq);

  const { id, name, image } = session.user;
  const messages: Message[] = [
    ...saved,
    ...sending
      .filter((draft) => !saved.some((m) => m.id === draft.id)) // may have arrived over the WebSocket already
      .map((draft) => ({ ...draft, seq: Infinity, issueId: room, author: { id, name, image: image ?? null }, reactions: [], editedAt: null })),
  ];

  const loadOlder = useCallback(() => {
    if (!isFetching && !isFetchNextPageError) void fetchNextPage();
  }, [isFetching, isFetchNextPageError, fetchNextPage]);

  const oldest = saved[0]?.seq ?? 0;
  const searching = showSeq !== undefined && oldest > showSeq && hasNextPage;
  useEffect(() => {
    if (searching) loadOlder();
  }, [searching, oldest, loadOlder]);

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">
        {messages.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <Mascot mood="happy" className="mb-2 w-32" />
              {empty}
            </EmptyHeader>
          </Empty>
        ) : (
          <MessageList messages={messages} hasOlder={hasNextPage} loadingOlder={isFetchingNextPage} onLoadOlder={loadOlder} className={column} showSeq={searching ? undefined : showSeq} onShown={onShown} />
        )}
      </div>
      <div className={cn(column, "shrink-0 pt-1 pb-4")}>
        {footer ?? (
          <MessageEditor
            onSubmit={(content) => send.mutateAsync({ ...content, id: crypto.randomUUID(), createdAt: new Date().toISOString() })}
          />
        )}
      </div>
    </>
  );
}

/** While the page is in view. `unread` also goes up when a request from before the last message was read comes back. */
function useMarkRead(seq: number | undefined) {
  const { org } = useActiveOrg();
  const queryClient = useQueryClient();
  const { data: unread } = useQuery(unreadQuery(org.id));
  useEffect(() => {
    if (!seq || !unread) return;
    const mark = () => document.visibilityState === "visible" && void markRead(queryClient, org.id, seq);
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [seq, unread, org.id]);
}
