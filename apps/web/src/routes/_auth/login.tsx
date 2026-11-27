import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { signInSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { redirectIfSignedIn, refreshAuth, safeRedirect } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Divider, GitHubButton } from "@/components/github-button";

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
  const [formError, setFormError] = useState<string | null>(search.error ? "Sign-in failed. Please try again." : null);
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
      ? await authClient.signIn.email({ email: data.identifier, password: data.password, callbackURL })
      : await authClient.signIn.username({ username: data.identifier, password: data.password });
    setLoading(false);

    if (error) {
      if (error.code === "EMAIL_NOT_VERIFIED") setUnverifiedEmail(isEmail ? data.identifier : "your email address");
      else setFormError(isEmail ? "Invalid email or password" : "Invalid username or password");
      return;
    }
    await refreshAuth(queryClient);
    await navigate({ to: redirectTo });
  }

  return (
    <Card>
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-500">Welcome back.</p>

      <div className="grid gap-4">
        <GitHubButton callbackURL={redirectTo} />
        <Divider />

        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {formError && <Alert>{formError}</Alert>}
          {unverifiedEmail && (
            <Alert tone="info">
              Your email isn't verified yet. We've sent a new verification link to <strong>{unverifiedEmail}</strong>.
            </Alert>
          )}
          <Field label="Email or username" name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} error={errors.identifier} autoFocus />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            error={errors.password}
            hint={
              <Link to="/forgot-password" className="underline">
                Forgot password?
              </Link>
            }
          />
          <Button type="submit" loading={loading}>
            Sign in
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-zinc-500">
        No account?{" "}
        <Link to="/signup" search={{ redirect: search.redirect }} className="font-medium text-zinc-900 underline">
          Sign up
        </Link>
      </p>
    </Card>
  );
}
