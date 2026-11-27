import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";
import { safeRedirect } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export const Route = createFileRoute("/_auth/verify-email")({
  validateSearch: z.object({ email: z.string().optional(), next: z.string().optional() }),
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { email, next } = Route.useSearch();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function resend() {
    if (!email) return;
    setStatus("sending");
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: `/email-verified?next=${encodeURIComponent(safeRedirect(next))}`,
    });
    setStatus(error ? "error" : "sent");
  }

  return (
    <Card>
      <h1 className="text-xl font-semibold">Check your inbox</h1>
      <p className="mt-2 text-sm text-zinc-600">
        We sent a verification link to {email ? <strong>{email}</strong> : "your email address"}. Click it to activate
        your account. The link expires in 1 hour.
      </p>

      <div className="mt-6 grid gap-3">
        {status === "sent" && <Alert tone="success">A new link is on its way.</Alert>}
        {status === "error" && <Alert>Couldn't resend the email. Please wait a moment and try again.</Alert>}
        {email && (
          <Button variant="secondary" onClick={resend} loading={status === "sending"} disabled={status === "sent"}>
            Resend email
          </Button>
        )}
        <Link to="/login" className="text-center text-sm text-zinc-500 underline">
          Back to sign in
        </Link>
      </div>
    </Card>
  );
}
