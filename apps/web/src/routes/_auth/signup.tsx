import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { PASSWORD_MIN_LENGTH, signUpSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { redirectIfSignedIn, safeRedirect } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Divider, GitHubButton } from "@/components/github-button";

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
      setFormError(error.message ?? "Could not create account");
      return;
    }
    await navigate({ to: "/verify-email", search: { email: data.email, next: redirectTo } });
  }

  return (
    <Card>
      <h1 className="text-xl font-semibold">Create your account</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-500">Plan work together with your team.</p>

      <div className="grid gap-4">
        <GitHubButton callbackURL={redirectTo} label="Sign up with GitHub" />
        <Divider />

        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && <Alert>{formError}</Alert>}
          <Field label="Name" name="name" autoComplete="name" error={errors.name} autoFocus />
          <Field label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            error={errors.password}
            hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
          />
          <Button type="submit" loading={loading}>
            Create account
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-zinc-500">
        Already have an account?{" "}
        <Link to="/login" search={{ redirect: search.redirect }} className="font-medium text-zinc-900 underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
