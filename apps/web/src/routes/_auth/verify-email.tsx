import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { safeRedirect } from "@/lib/session";
import { AuthPage, textLink } from "@/components/auth/auth-page";
import { LoadingButton } from "@/components/loading-button";

export const Route = createFileRoute("/_auth/verify-email")({
  validateSearch: z.object({ email: z.string().optional(), next: z.string().optional() }),
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { email, next } = Route.useSearch();
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");

  async function resend() {
    if (!email) return;
    setStatus("sending");
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: `/email-verified?next=${encodeURIComponent(safeRedirect(next))}`,
    });
    setStatus(error ? "idle" : "sent");
    if (error) toast.error("Nem sikerült újraküldeni az e-mailt", { description: "Várj egy kicsit, és próbáld újra." });
    else toast.success("Elküldtük az új linket");
  }

  return (
    <AuthPage
      title="Nézd meg a postaládád"
      description={
        <>
          Megerősítő linket küldtünk ide: {email ? <strong>{email}</strong> : "az e-mail-címed"}. Kattints rá a fiókod aktiválásához. A link 1
          óráig érvényes.
        </>
      }
      footer={
        <Link to="/login" className={textLink}>
          Vissza a bejelentkezéshez
        </Link>
      }
    >
      {email && (
        <LoadingButton variant="outline" onClick={resend} loading={status === "sending"} disabled={status === "sent"}>
          E-mail újraküldése
        </LoadingButton>
      )}
    </AuthPage>
  );
}
