import { useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { messagesQuery } from "@/lib/messages";
import { tasksQuery } from "@/lib/tasks";
import { ChatRoom } from "@/components/chat/chat-room";

export const Route = createFileRoute("/$orgSlug/chat")({
  /** `message` is the `seq` of the one to jump to. */
  validateSearch: z.object({ message: z.number().int().positive().optional().catch(undefined) }),
  loader: ({ context: { queryClient, organizationId } }) =>
    Promise.all([
      queryClient.infiniteQuery({ ...messagesQuery(organizationId), staleTime: "static" }),
      queryClient.query({ ...tasksQuery(organizationId), staleTime: "static" }), // for mentioning them
    ]),
  component: ChatPage,
});

function ChatPage() {
  const { message } = Route.useSearch();
  const navigate = Route.useNavigate();
  // Forgotten once it's shown, so the same link works again.
  const onShown = useCallback(() => void navigate({ search: {}, replace: true, resetScroll: false }), [navigate]);
  return (
    <div data-fill className="h-full">
      <ChatRoom showSeq={message} onShown={onShown} />
    </div>
  );
}
