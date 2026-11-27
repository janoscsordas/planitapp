import { Link, createFileRoute } from "@tanstack/react-router";
import { refreshAuth } from "@/lib/session";
import { Card } from "@/components/ui/card";

/** Landing page for the account-deletion confirmation link. */
export const Route = createFileRoute("/_auth/account-deleted")({
  beforeLoad: ({ context }) => refreshAuth(context.queryClient),
  component: () => (
    <Card>
      <h1 className="text-xl font-semibold">Account deleted</h1>
      <p className="mt-2 text-sm text-zinc-600">Your account and its data have been removed. Sorry to see you go.</p>
      <Link to="/signup" className="mt-6 inline-block text-sm font-medium underline">
        Create a new account
      </Link>
    </Card>
  ),
});
