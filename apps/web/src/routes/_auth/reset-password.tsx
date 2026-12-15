import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { toast } from "sonner";
import { PASSWORD_MIN_LENGTH, passwordSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { refreshAuth } from "@/lib/session";
import { AuthPage, textLink } from "@/components/auth/auth-page";
import { FieldGroup } from "@/components/ui/field";
import { PasswordField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "A két jelszó nem egyezik" });

/** Reached from the reset email: Better Auth redirects here with ?token=… (or ?error=INVALID_TOKEN). */
export const Route = createFileRoute("/_auth/reset-password")({
  validateSearch: z.object({ token: z.string().optional(), error: z.string().optional() }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token, error: linkError } = Route.useSearch();
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!token || linkError) {
    return (
      <AuthPage title="A link lejárt" description="Ez a jelszó-beállító link érvénytelen vagy lejárt.">
        <Link to="/forgot-password" className={textLink}>
          Új link kérése
        </Link>
      </AuthPage>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(schema, formValues(e.currentTarget));
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    setFormError(null);
    const { error } = await authClient.resetPassword({ newPassword: data.password, token });
    setLoading(false);
    if (error) {
      setFormError(errorMessage(error, "Nem sikerült beállítani az új jelszót"));
      return;
    }
    // All sessions were revoked as part of the reset.
    await refreshAuth(queryClient);
    await navigate({ to: "/login" });
    toast.success("Jelszó módosítva", { description: "Jelentkezz be az új jelszavaddal." });
  }

  return (
    <AuthPage title="Új jelszó beállítása" description="Mindenhol kijelentkeztetünk, utána az új jelszóval léphetsz be.">
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup className="gap-5">
          {formError && <StatusAlert>{formError}</StatusAlert>}
          <PasswordField
            label="Új jelszó"
            name="password"
            autoComplete="new-password"
            error={errors.password}
            hint={`Legalább ${PASSWORD_MIN_LENGTH} karakter`}
            autoFocus
          />
          <PasswordField label="Új jelszó még egyszer" name="confirm" autoComplete="new-password" error={errors.confirm} />
          <LoadingButton type="submit" loading={loading}>
            Jelszó mentése
          </LoadingButton>
        </FieldGroup>
      </form>
    </AuthPage>
  );
}
