import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";

export const Route = createFileRoute("/$orgSlug/chat")({
  component: () => <ComingSoon to="/$orgSlug/chat" />,
});
