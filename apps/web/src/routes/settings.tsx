import { createFileRoute, redirect } from "@tanstack/react-router";

/** The settings are a dialog; this address is for links in emails. */
export const Route = createFileRoute("/settings")({
  beforeLoad: () => {
    throw redirect({ to: "/projects", search: { settings: "profile" }, replace: true });
  },
});
