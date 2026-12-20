import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { toast } from "sonner";
import { PASSWORD_MIN_LENGTH, signUpSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { redirectIfSignedIn, safeRedirect } from "@/lib/session";
import { AuthPage, textLink } from "@/components/auth/auth-page";
import { FieldGroup, FieldSeparator } from "@/components/ui/field";
import { PasswordField, TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import { GitHubButton } from "@/components/auth/github-button";
import { LegalConsent } from "@/components/auth/legal-consent";

export const Route = createFileRoute("/_auth/signup")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: ({ context, search }) => redirectIfSignedIn(context.queryClient, search.redirect),
  component: SignUpPage,
});

function SignUpPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const redirectTo = safeRedirect(search.redirect);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(signUpSchema, formValues(e.currentTarget));
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    setFormError(null);
    const { error } = await authClient.signUp.email({
      ...data,
      callbackURL: `/email-verified?next=${encodeURIComponent(redirectTo)}`,
    });
    setLoading(false);

    if (error) {
      setFormError(errorMessage(error, "Nem sikerült létrehozni a fiókot"));
      return;
    }
    await navigate({ to: "/verify-email", search: { email: data.email, next: redirectTo } });
    // Deliberately not "Account created": sign-up responds the same way when the email is already registered.
    toast.success("Már majdnem kész!", { description: "Erősítsd meg az e-mail-címed a regisztráció befejezéséhez." });
  }

  return (
    <AuthPage
      title="Fiók létrehozása"
      description="Tervezz együtt a csapatoddal."
      footer={
        <>
          Van már fiókod?{" "}
          <Link to="/login" search={{ redirect: search.redirect }} className={textLink}>
            Bejelentkezés
          </Link>
        </>
      }
    >
      <GitHubButton callbackURL={redirectTo} label="Regisztráció GitHub-fiókkal" />
      <FieldSeparator>vagy</FieldSeparator>

      <form onSubmit={onSubmit} noValidate>
        <FieldGroup className="gap-5">
          {formError && <StatusAlert>{formError}</StatusAlert>}
          <TextField label="Név" placeholder="Kovács Anna" name="name" autoComplete="name" error={errors.name} autoFocus />
          <TextField label="E-mail-cím" placeholder="nev@pelda.hu" name="email" type="email" autoComplete="email" error={errors.email} />
          <PasswordField
            label="Jelszó"
            name="password"
            autoComplete="new-password"
            error={errors.password}
            hint={`Legalább ${PASSWORD_MIN_LENGTH} karakter`}
          />
          <LoadingButton type="submit" loading={loading}>
            Fiók létrehozása
          </LoadingButton>
        </FieldGroup>
      </form>
      <LegalConsent action="A regisztrációval" />
    </AuthPage>
  );
}
