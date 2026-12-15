import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { emailSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { AuthPage, textLink } from "@/components/auth/auth-page";
import { FieldGroup } from "@/components/ui/field";
import { TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";

export const Route = createFileRoute("/_auth/forgot-password")({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(z.object({ email: emailSchema }), formValues(e.currentTarget));
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    setFormError(null);
    const { error } = await authClient.requestPasswordReset({ email: data.email, redirectTo: "/reset-password" });
    setLoading(false);
    if (error) setFormError(errorMessage(error, "Nem sikerült elküldeni az e-mailt"));
    else setSentTo(data.email);
  }

  return (
    <AuthPage
      title="Elfelejtett jelszó"
      description="Add meg az e-mail-címed, és küldünk egy linket az új jelszó beállításához."
      footer={
        <Link to="/login" className={textLink}>
          Vissza a bejelentkezéshez
        </Link>
      }
    >
      {sentTo ? (
        <StatusAlert tone="success">
          Ha van fiók ezzel a címmel (<strong>{sentTo}</strong>), hamarosan megérkezik a link. 1 óráig érvényes.
        </StatusAlert>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup className="gap-5">
            {formError && <StatusAlert>{formError}</StatusAlert>}
            <TextField label="E-mail-cím" placeholder="nev@pelda.hu" name="email" type="email" autoComplete="email" error={errors.email} autoFocus />
            <LoadingButton type="submit" loading={loading}>
              Link küldése
            </LoadingButton>
          </FieldGroup>
        </form>
      )}
    </AuthPage>
  );
}
