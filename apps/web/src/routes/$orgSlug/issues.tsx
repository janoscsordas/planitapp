import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";

export const Route = createFileRoute("/$orgSlug/issues")({
  component: () => <ComingSoon to="/$orgSlug/issues" />,
});
