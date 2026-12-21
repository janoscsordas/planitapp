import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { FREE_MEMBER_LIMIT, roleLabel } from "@planit/shared";
import { api, unwrap } from "@/lib/api";
import { refreshAuth, requireSession } from "@/lib/session";
import { errorMessage } from "@/lib/utils";
import { AuthPage, textLink } from "@/components/auth/auth-page";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";

/** Shareable invite link landing page. Signed-out visitors sign in/up first and come back here. */
export const Route = createFileRoute("/_auth/join/$token")({
  beforeLoad: ({ context, location }) => requireSession(context.queryClient, location.href),
  loader: async ({ params }) => {
    try {
      return { preview: await unwrap(api.join[":token"].$get({ param: { token: params.token } })), error: null };
    } catch (err) {
      return { preview: null, error: errorMessage(err, "Ez a meghívólink nem működik.") };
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
      <AuthPage title="A meghívólink nem elérhető" description={<>{loadError} Kérj újat a csapatodtól.</>}>
        <Link to="/" className={textLink}>
          Tovább a PlanitAppba
        </Link>
      </AuthPage>
    );
  }

  const { organization, role, memberCount, alreadyMember, full } = preview;
  const closed = full && !alreadyMember;

  async function join() {
    setLoading(true);
    setError(null);
    try {
      await unwrap(api.join[":token"].$post({ param: { token } }));
      await refreshAuth(queryClient);
      queryClient.removeQueries({ queryKey: ["organization"] });
      await navigate({ to: "/$orgSlug", params: { orgSlug: organization.slug } });
      if (!alreadyMember) toast.success(`Csatlakoztál: ${organization.name}`);
    } catch (err) {
      setError(errorMessage(err, "Nem sikerült csatlakozni"));
      setLoading(false);
    }
  }

  return (
    <AuthPage
      title={`Meghívó: ${organization.name}`}
      description={
        <>
          {alreadyMember ? (
            <>Már tagja vagy ennek a projektnek.</>
          ) : (
            <>
              Meghívtak ide: <strong>{organization.name}</strong> (szerepkör: <strong>{roleLabel(role)}</strong>). Jelenlegi taglétszám:{" "}
              {memberCount} fő.
            </>
          )}
        </>
      }
    >
      {error && <StatusAlert>{error}</StatusAlert>}
      {closed ? (
        <StatusAlert tone="info">
          Ez a projekt betelt: az ingyenes csomagban legfeljebb {FREE_MEMBER_LIMIT} tagja lehet. Szólj annak, aki a linket küldte, hogy
          csináljon helyet.
        </StatusAlert>
      ) : (
        <LoadingButton onClick={join} loading={loading}>
          {alreadyMember ? "Projekt megnyitása" : "Csatlakozás"}
        </LoadingButton>
      )}
    </AuthPage>
  );
}
