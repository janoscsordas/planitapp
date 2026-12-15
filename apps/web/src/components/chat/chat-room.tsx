import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { ArrowDownIcon } from "lucide-react";
import type { Message } from "@planit/shared";
import { formatDay, formatTime, toDay } from "@/lib/dates";
import { markRead, messagesQuery, unreadQuery, useMessageMutations, useSendingMessages } from "@/lib/messages";
import { useActiveOrg } from "@/lib/org";
import { cn } from "@/lib/utils";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Marker, MarkerContent } from "@/components/ui/marker";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerScrollable,
} from "@/components/ui/message-scroller";
import { Spinner } from "@/components/ui/spinner";
import { Mascot } from "@/components/mascot";
import { PageHeader } from "@/components/page-header";
import { AssigneeAvatars } from "@/components/tasks/task-meta";
import { ChatMessage } from "./chat-message";
import { MessageEditor } from "./message-editor";

/** Messages of the same person within this time share a name and a picture. */
const GROUP_MINUTES = 5;
/** The time is shown again after a pause this long. Otherwise it's next to the message on hover. */
const TIME_AFTER_MINUTES = 30;

/** The messages and the editor line up, and don't get too wide on big screens. */
const column = "mx-auto w-full max-w-4xl px-4";

const minutesBetween = (a: Message, b: Message) => (new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) / 60_000;

/** Fills its parent, which has to have a height. */
export function ChatRoom() {
  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <Room />
    </MessageScrollerProvider>
  );
}

function Room() {
  const { org, session } = useActiveOrg();
  const { data, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = useSuspenseInfiniteQuery(messagesQuery(org.id));
  const { send } = useMessageMutations(org.id);
  const sending = useSendingMessages(org.id);
  const { scrollToEnd } = useMessageScroller();

  const saved = useMemo(() => data.pages.toReversed().flatMap((page) => page.messages), [data]);
  useMarkRead(saved.at(-1)?.seq);

  const { id, name, image } = session.user;
  const messages: Message[] = [
    ...saved,
    ...sending
      .filter((draft) => !saved.some((m) => m.id === draft.id)) // may have arrived over the WebSocket already
      .map((draft) => ({ ...draft, seq: Infinity, author: { id, name, image: image ?? null }, editedAt: null })),
  ];

  // Scrolled to the top: show what came before.
  const { start: canScrollUp } = useMessageScrollerScrollable();
  useEffect(() => {
    if (!canScrollUp && hasNextPage && !isFetching && !isFetchNextPageError) void fetchNextPage();
  }, [canScrollUp, hasNextPage, isFetching, isFetchNextPageError]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Chat" detail={`${org.members.length} tag`}>
        <AssigneeAvatars label="Tagok" members={org.members} />
      </PageHeader>
      <div className="flex min-h-0 flex-1 flex-col">
        {messages.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <Mascot mood="happy" className="mb-2 w-32" />
              <EmptyTitle>
                <h2>Még csend van</h2>
              </EmptyTitle>
              <EmptyDescription>Köszönj be a csapatnak! A @ jellel embereket, a # jellel feladatokat említhetsz meg.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <MessageScroller className="flex-1">
            {isFetchingNextPage && <Spinner className="absolute inset-x-0 top-2 z-10 mx-auto" />}
            <MessageScrollerViewport aria-label="Üzenetek" className="outline-none">
              <MessageScrollerContent className={cn(column, "gap-0.5 pb-4")}>
                {messages.map((message, i) => {
                  const previous = messages[i - 1];
                  const next = messages[i + 1];
                  const day = toDay(new Date(message.createdAt));
                  // The oldest one loaded may not be the first of its day.
                  const newDay = previous ? toDay(new Date(previous.createdAt)) !== day : !hasNextPage;
                  const showTime = newDay || (!!previous && minutesBetween(previous, message) > TIME_AFTER_MINUTES);
                  return (
                    <MessageScrollerItem key={message.id} messageId={message.id} className="[contain-intrinsic-size:auto_3rem]">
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
                      />
                    </MessageScrollerItem>
                  );
                })}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton className="rounded-full border shadow-sm">
              <ArrowDownIcon />
              <span className="sr-only">Ugrás a legújabb üzenetre</span>
            </MessageScrollerButton>
          </MessageScroller>
        )}
      </div>
      <div className={cn(column, "shrink-0 pt-1 pb-4")}>
        <MessageEditor
          onSubmit={(content) => {
            requestAnimationFrame(() => scrollToEnd());
            return send.mutateAsync({ ...content, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
          }}
        />
      </div>
    </div>
  );
}

function isSameGroup(a: Message, b: Message) {
  const [from, to] = [new Date(a.createdAt), new Date(b.createdAt)];
  return !!a.author && a.author.id === b.author?.id && minutesBetween(a, b) < GROUP_MINUTES && toDay(from) === toDay(to);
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
