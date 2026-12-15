import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { toast } from "sonner";
import { refreshAuth, safeRedirect, sessionQuery } from "@/lib/session";
import { AuthPage, textLink } from "@/components/auth/auth-page";

const messages: Record<string, string> = {
  TOKEN_EXPIRED: "Ez a link lejárt. Jelentkezz be, és küldünk egy újat.",
  INVALID_TOKEN: "Ez a link érvénytelen, vagy már felhasználták.",
  USER_NOT_FOUND: "Nem találjuk a linkhez tartozó fiókot.",
  INVALID_USER: "Ez a link egy másik fiókhoz tartozik. Jelentkezz ki, és próbáld újra.",
};

/** Landing page for email-verification links (sign-up and email change). Better Auth adds ?error= on failure. */
export const Route = createFileRoute("/_auth/email-verified")({
  validateSearch: z.object({ error: z.string().optional(), next: z.string().optional() }),
  beforeLoad: async ({ context, search }) => {
    if (search.error) return;
    // The link signed the user in (or updated their email): drop the cached session and continue.
    await refreshAuth(context.queryClient);
    if (await context.queryClient.query({ ...sessionQuery, staleTime: "static" })) toast.success("E-mail-cím megerősítve");
    throw redirect({ to: safeRedirect(search.next) });
  },
  component: EmailVerifiedError,
});

function EmailVerifiedError() {
  const { error } = Route.useSearch();
  return (
    <AuthPage title="Nem sikerült a megerősítés" description={messages[error ?? ""] ?? "Hiba történt az e-mail-címed megerősítésekor."}>
      <Link to="/login" className={textLink}>
        Tovább a bejelentkezéshez
      </Link>
    </AuthPage>
  );
}
