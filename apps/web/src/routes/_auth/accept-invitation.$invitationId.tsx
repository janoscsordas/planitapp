import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { roleLabel } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { refreshAuth, requireSession } from "@/lib/session";
import { errorMessage } from "@/lib/utils";
import { AuthPage, textLink } from "@/components/auth-page";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";

export const Route = createFileRoute("/_auth/accept-invitation/$invitationId")({
  // Not signed in? Sign in or sign up first, then come back here.
  beforeLoad: ({ context, location }) => requireSession(context.queryClient, location.href),
  loader: async ({ params }) => {
    const { data, error } = await authClient.organization.getInvitation({ query: { id: params.invitationId } });
    return { invitation: data, error: error ? errorMessage(error, "A meghívó nem található") : null };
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
      <AuthPage
        title="A meghívó nem elérhető"
        description={
          <>
            {loadError}. Lehet, hogy lejárt, visszavonták, vagy nem arra az e-mail-címre szól, amellyel bejelentkeztél.
          </>
        }
      >
        <Link to="/" className={textLink}>
          Tovább a PlanitAppba
        </Link>
      </AuthPage>
    );
  }

  async function accept() {
    setPending("accept");
    setError(null);
    const { error } = await authClient.organization.acceptInvitation({ invitationId: invitation!.id });
    if (error) {
      setError(errorMessage(error, "Nem sikerült elfogadni a meghívót"));
      setPending(null);
      return;
    }
    await authClient.organization.setActive({ organizationId: invitation!.organizationId });
    await refreshAuth(queryClient);
    await navigate({ to: "/dashboard" });
    toast.success(`Csatlakoztál: ${invitation!.organizationName}`);
  }

  async function reject() {
    setPending("reject");
    setError(null);
    const { error } = await authClient.organization.rejectInvitation({ invitationId: invitation!.id });
    if (error) {
      setError(errorMessage(error, "Nem sikerült elutasítani a meghívót"));
      setPending(null);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["user-invitations"] });
    await navigate({ to: "/" });
    toast.success("Meghívó elutasítva");
  }

  return (
    <AuthPage
      title={`Meghívó: ${invitation.organizationName}`}
      description={
        <>
          {invitation.inviterEmail} meghívott ide: <strong>{invitation.organizationName}</strong> (szerepkör:{" "}
          <strong>{roleLabel(invitation.role)}</strong>).
        </>
      }
    >
      {error && <StatusAlert>{error}</StatusAlert>}
      <div className="grid grid-cols-2 gap-3">
        <LoadingButton variant="outline" onClick={reject} loading={pending === "reject"} disabled={!!pending}>
          Elutasítás
        </LoadingButton>
        <LoadingButton onClick={accept} loading={pending === "accept"} disabled={!!pending}>
          Elfogadás
        </LoadingButton>
      </div>
    </AuthPage>
  );
}
