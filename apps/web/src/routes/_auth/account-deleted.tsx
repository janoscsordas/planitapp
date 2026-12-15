import { Link, createFileRoute } from "@tanstack/react-router";
import { refreshAuth } from "@/lib/session";
import { AuthPage, textLink } from "@/components/auth/auth-page";

/** Landing page for the account-deletion confirmation link. */
export const Route = createFileRoute("/_auth/account-deleted")({
  beforeLoad: ({ context }) => refreshAuth(context.queryClient),
  component: () => (
    <AuthPage title="Fiók törölve" description="A fiókodat és az adataidat töröltük. Sajnáljuk, hogy elmész.">
      <Link to="/signup" className={textLink}>
        Új fiók létrehozása
      </Link>
    </AuthPage>
  ),
});
