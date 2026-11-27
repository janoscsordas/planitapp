import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { authClient } from "@/lib/auth-client";
import { api, unwrap } from "@/lib/api";
import { refreshAuth, requireSession } from "@/lib/session";
import { errorMessage } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

/** Shareable invite link landing page. Signed-out visitors sign in/up first and come back here. */
export const Route = createFileRoute("/_auth/join/$token")({
  beforeLoad: ({ context, location }) => requireSession(context.queryClient, location.href),
  loader: async ({ params }) => {
    try {
      return { preview: await unwrap(api.join[":token"].$get({ param: { token: params.token } })), error: null };
    } catch (err) {
      return { preview: null, error: errorMessage(err, "This invite link doesn't work.") };
    }
  },
  component: JoinPage,
});

function JoinPage() {
  const { token } = Route.useParams();
  const { preview, error: loadError } = Route.useLoaderData();
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!preview) {
    return (
      <Card>
        <h1 className="text-xl font-semibold">Invite link unavailable</h1>
        <p className="mt-2 text-sm text-zinc-600">{loadError} Ask your team for a new one.</p>
        <Link to="/" className="mt-6 inline-block text-sm font-medium underline">
          Continue to PlanitApp
        </Link>
      </Card>
    );
  }

  async function join() {
    setLoading(true);
    setError(null);
    try {
      const { organizationId } = await unwrap(api.join[":token"].$post({ param: { token } }));
      await authClient.organization.setActive({ organizationId });
      await refreshAuth(queryClient);
      queryClient.removeQueries({ queryKey: ["organization"] });
      await navigate({ to: "/dashboard" });
    } catch (err) {
      setError(errorMessage(err, "Could not join"));
      setLoading(false);
    }
  }

  const { organization, role, memberCount, alreadyMember } = preview;
  return (
    <Card>
      <h1 className="text-xl font-semibold">Join {organization.name}</h1>
      <p className="mt-2 text-sm text-zinc-600">
        {alreadyMember ? (
          <>You're already a member of {organization.name}.</>
        ) : (
          <>
            You've been invited to join <strong>{organization.name}</strong> as <strong>{role}</strong>. {memberCount}{" "}
            {memberCount === 1 ? "person is" : "people are"} already there.
          </>
        )}
      </p>
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <Button className="mt-6 w-full" onClick={join} loading={loading}>
        {alreadyMember ? `Open ${organization.name}` : `Join ${organization.name}`}
      </Button>
    </Card>
  );
}
