import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { refreshAuth, safeRedirect } from "@/lib/session";
import { Card } from "@/components/ui/card";

const messages: Record<string, string> = {
  TOKEN_EXPIRED: "This link has expired. Sign in to get a new one.",
  INVALID_TOKEN: "This link is invalid or has already been used.",
  USER_NOT_FOUND: "We couldn't find the account for this link.",
  INVALID_USER: "This link belongs to a different account. Sign out and try again.",
};

/** Landing page for email-verification links (sign-up and email change). Better Auth adds ?error= on failure. */
export const Route = createFileRoute("/_auth/email-verified")({
  validateSearch: z.object({ error: z.string().optional(), next: z.string().optional() }),
  beforeLoad: async ({ context, search }) => {
    if (search.error) return;
    // The link signed the user in (or updated their email): drop the cached session and continue.
    await refreshAuth(context.queryClient);
    throw redirect({ to: safeRedirect(search.next) });
  },
  component: EmailVerifiedError,
});

function EmailVerifiedError() {
  const { error } = Route.useSearch();
  return (
    <Card>
      <h1 className="text-xl font-semibold">Verification failed</h1>
      <p className="mt-2 text-sm text-zinc-600">{messages[error ?? ""] ?? "Something went wrong verifying your email."}</p>
      <Link to="/login" className="mt-6 inline-block text-sm font-medium underline">
        Go to sign in
      </Link>
    </Card>
  );
}
