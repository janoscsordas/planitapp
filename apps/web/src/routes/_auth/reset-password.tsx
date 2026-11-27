import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { PASSWORD_MIN_LENGTH, passwordSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { refreshAuth } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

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
      <Card>
        <h1 className="text-xl font-semibold">Link expired</h1>
        <p className="mt-2 text-sm text-zinc-600">This reset link is invalid or has expired.</p>
        <Link to="/forgot-password" className="mt-6 inline-block text-sm font-medium underline">
          Request a new link
        </Link>
      </Card>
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
      setFormError(error.message ?? "Could not reset password");
      return;
    }
    // All sessions were revoked as part of the reset.
    await refreshAuth(queryClient);
    await navigate({ to: "/login" });
  }

  return (
    <Card>
      <h1 className="text-xl font-semibold">Choose a new password</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-500">You'll be signed out everywhere and can sign in with it right away.</p>
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {formError && <Alert>{formError}</Alert>}
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          error={errors.password}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
          autoFocus
        />
        <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" error={errors.confirm} />
        <Button type="submit" loading={loading}>
          Reset password
        </Button>
      </form>
    </Card>
  );
}
