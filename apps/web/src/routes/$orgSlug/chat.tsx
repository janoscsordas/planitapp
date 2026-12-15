import { createFileRoute } from "@tanstack/react-router";
import { messagesQuery } from "@/lib/messages";
import { tasksQuery } from "@/lib/tasks";
import { ChatRoom } from "@/components/chat/chat-room";

export const Route = createFileRoute("/$orgSlug/chat")({
  loader: ({ context: { queryClient, organizationId } }) =>
    Promise.all([
      queryClient.infiniteQuery({ ...messagesQuery(organizationId), staleTime: "static" }),
      queryClient.query({ ...tasksQuery(organizationId), staleTime: "static" }), // for mentioning them
    ]),
  component: ChatPage,
});

function ChatPage() {
  return (
    <div data-fill className="flex h-full flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Chat</h1>
      <div className="min-h-0 flex-1">
        <ChatRoom />
      </div>
    </div>
  );
}
