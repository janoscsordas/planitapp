import { createFileRoute, redirect } from "@tanstack/react-router";
import { sessionQuery } from "@/lib/session";

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.query({ ...sessionQuery, staleTime: "static" });
    throw redirect({ to: session ? "/projects" : "/login" });
  },
});
