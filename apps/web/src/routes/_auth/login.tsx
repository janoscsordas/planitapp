import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { toast } from "sonner";
import { signInSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { redirectIfSignedIn, refreshAuth, safeRedirect } from "@/lib/session";
import { AuthPage, textLink } from "@/components/auth/auth-page";
import { FieldGroup, FieldSeparator } from "@/components/ui/field";
import { PasswordField, TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import { GitHubButton } from "@/components/auth/github-button";
import { LegalConsent } from "@/components/auth/legal-consent";

export const Route = createFileRoute("/_auth/login")({
  validateSearch: z.object({ redirect: z.string().optional(), error: z.string().optional() }),
  beforeLoad: ({ context, search }) => redirectIfSignedIn(context.queryClient, search.redirect),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const redirectTo = safeRedirect(search.redirect);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(search.error ? "Nem sikerült a bejelentkezés. Próbáld újra." : null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(signInSchema, formValues(e.currentTarget));
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    setFormError(null);
    setUnverifiedEmail(null);
    // Used for the verification link that is re-sent when the email is unverified.
    const callbackURL = `/email-verified?next=${encodeURIComponent(redirectTo)}`;
    const isEmail = data.identifier.includes("@");
    const { error } = isEmail
      ? await authClient.signIn.email(
          { email: data.identifier, password: data.password, callbackURL },
          {
            // Better Auth would also send a successful sign-in to callbackURL; we navigate ourselves below.
            onSuccess: (ctx) => {
              ctx.data.redirect = false;
            },
          },
        )
      : await authClient.signIn.username({ username: data.identifier, password: data.password });
    setLoading(false);

    if (error) {
      if (error.code === "EMAIL_NOT_VERIFIED") setUnverifiedEmail(isEmail ? data.identifier : "a fiókod e-mail-címe");
      else if (error.status === 429) setFormError(errorMessage(error));
      else setFormError(isEmail ? "Hibás e-mail-cím vagy jelszó" : "Hibás felhasználónév vagy jelszó");
      return;
    }
    await refreshAuth(queryClient);
    await navigate({ to: redirectTo });
    toast.success("Sikeres bejelentkezés");
  }

  return (
    <AuthPage
      title="Üdv újra itt!"
      description="Jelentkezz be a fiókodba"
      footer={
        <>
          Nincs még fiókod?{" "}
          <Link to="/signup" search={{ redirect: search.redirect }} className={textLink}>
            Regisztráció
          </Link>
        </>
      }
    >
      <GitHubButton callbackURL={redirectTo} />
      <FieldSeparator>vagy</FieldSeparator>

      <form onSubmit={onSubmit} noValidate>
        <FieldGroup className="gap-5">
          {formError && <StatusAlert>{formError}</StatusAlert>}
          {unverifiedEmail && (
            <StatusAlert tone="info">
              Az e-mail-címed még nincs megerősítve. Új megerősítő linket küldtünk ide: <strong>{unverifiedEmail}</strong>.
            </StatusAlert>
          )}
          <TextField
            label="E-mail-cím vagy felhasználónév"
            placeholder="nev@pelda.hu"
            name="identifier"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            error={errors.identifier}
            autoFocus
          />
          <PasswordField
            label="Jelszó"
            name="password"
            autoComplete="current-password"
            error={errors.password}
            labelAction={
              <Link
                to="/forgot-password"
                className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Elfelejtett jelszó?
              </Link>
            }
          />
          <LoadingButton type="submit" loading={loading}>
            Bejelentkezés
          </LoadingButton>
        </FieldGroup>
      </form>
      <LegalConsent action="A folytatással" />
    </AuthPage>
  );
}
