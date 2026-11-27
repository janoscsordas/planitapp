import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { authClient } from "@/lib/auth-client";
import { refreshAuth, requireSession } from "@/lib/session";
import { errorMessage } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export const Route = createFileRoute("/_auth/accept-invitation/$invitationId")({
  // Not signed in? Sign in or sign up first, then come back here.
  beforeLoad: ({ context, location }) => requireSession(context.queryClient, location.href),
  loader: async ({ params }) => {
    const { data, error } = await authClient.organization.getInvitation({ query: { id: params.invitationId } });
    return { invitation: data, error: error ? errorMessage(error, "Invitation not found") : null };
  },
  component: AcceptInvitationPage,
});

function AcceptInvitationPage() {
  const { invitation, error: loadError } = Route.useLoaderData();
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const [pending, setPending] = useState<"accept" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!invitation) {
    return (
      <Card>
        <h1 className="text-xl font-semibold">Invitation unavailable</h1>
        <p className="mt-2 text-sm text-zinc-600">
          {loadError}. It may have expired, been cancelled, or been sent to a different email address than the one
          you're signed in with.
        </p>
        <Link to="/" className="mt-6 inline-block text-sm font-medium underline">
          Continue to PlanitApp
        </Link>
      </Card>
    );
  }

  async function accept() {
    setPending("accept");
    setError(null);
    const { error } = await authClient.organization.acceptInvitation({ invitationId: invitation!.id });
    if (error) {
      setError(error.message ?? "Could not accept invitation");
      setPending(null);
      return;
    }
    await authClient.organization.setActive({ organizationId: invitation!.organizationId });
    await refreshAuth(queryClient);
    await navigate({ to: "/dashboard" });
  }

  async function reject() {
    setPending("reject");
    setError(null);
    const { error } = await authClient.organization.rejectInvitation({ invitationId: invitation!.id });
    if (error) {
      setError(error.message ?? "Could not decline invitation");
      setPending(null);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["user-invitations"] });
    await navigate({ to: "/" });
  }

  return (
    <Card>
      <h1 className="text-xl font-semibold">Join {invitation.organizationName}</h1>
      <p className="mt-2 text-sm text-zinc-600">
        {invitation.inviterEmail} invited you to join <strong>{invitation.organizationName}</strong> as{" "}
        <strong>{invitation.role}</strong>.
      </p>
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={reject} loading={pending === "reject"} disabled={!!pending}>
          Decline
        </Button>
        <Button onClick={accept} loading={pending === "accept"} disabled={!!pending}>
          Accept
        </Button>
      </div>
    </Card>
  );
}
