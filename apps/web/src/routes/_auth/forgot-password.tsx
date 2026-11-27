import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { emailSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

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
    if (error) setFormError(error.message ?? "Could not send reset email");
    else setSentTo(data.email);
  }

  return (
    <Card>
      <h1 className="text-xl font-semibold">Reset your password</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-500">Enter your email and we'll send you a reset link.</p>

      {sentTo ? (
        <Alert tone="success">
          If an account exists for <strong>{sentTo}</strong>, a reset link is on its way. It expires in 1 hour.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && <Alert>{formError}</Alert>}
          <Field label="Email" name="email" type="email" autoComplete="email" error={errors.email} autoFocus />
          <Button type="submit" loading={loading}>
            Send reset link
          </Button>
        </form>
      )}

      <Link to="/login" className="mt-6 block text-center text-sm text-zinc-500 underline">
        Back to sign in
      </Link>
    </Card>
  );
}
