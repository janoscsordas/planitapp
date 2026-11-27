import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { profileSetupSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { validate, type FieldErrors } from "@/lib/form";
import { refreshAuth, requireSession, safeRedirect, sessionQuery } from "@/lib/session";
import { useUsernameCheck } from "@/lib/use-username-check";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { AvatarPicker } from "@/components/avatar";

/** Account setup, shown once after the email is verified (or after GitHub sign-up if the username was taken). */
export const Route = createFileRoute("/_auth/welcome")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: async ({ context, location, search }) => {
    const session = await requireSession(context.queryClient, location.href, { requireProfile: false });
    if (session.user.username) throw redirect({ to: safeRedirect(search.redirect) });
    return { session };
  },
  component: WelcomePage,
});

function WelcomePage() {
  const search = Route.useSearch();
  const { queryClient, session: initial } = Route.useRouteContext();
  const session = useQuery(sessionQuery).data ?? initial;
  const navigate = useNavigate();

  const [name, setName] = useState(initial.user.name);
  const [username, setUsername] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const check = useUsernameCheck(username);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(profileSetupSchema, { name, username });
    setErrors(errors ?? {});
    if (!data) return;
    if (check.status === "taken") return setErrors({ username: check.message });

    setLoading(true);
    setFormError(null);
    const { error } = await authClient.updateUser({ name: data.name, username: data.username, displayUsername: data.username });
    setLoading(false);
    if (error) {
      if (error.code === "USERNAME_IS_ALREADY_TAKEN") setErrors({ username: "That username is taken" });
      else setFormError(error.message ?? "Could not save your profile");
      return;
    }
    await refreshAuth(queryClient);
    await navigate({ to: safeRedirect(search.redirect) });
  }

  return (
    <Card>
      <h1 className="text-xl font-semibold">Set up your account</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-500">This is how your teammates will see you.</p>

      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        {formError && <Alert>{formError}</Alert>}
        <AvatarPicker
          name={name || session.user.email}
          image={session.user.image}
          onChange={() => queryClient.invalidateQueries({ queryKey: ["session"] })}
        />
        <Field label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
        <Field
          label="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={errors.username ?? (check.status === "taken" || check.status === "invalid" ? check.message : undefined)}
          hint={
            check.status === "checking"
              ? "Checking…"
              : check.status === "available"
                ? `✓ @${username.trim().toLowerCase()} is available`
                : "Teammates can @mention you with it. Letters, numbers, _ and ."
          }
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
        />
        <Button type="submit" loading={loading} disabled={check.status === "checking"}>
          Continue
        </Button>
      </form>
    </Card>
  );
}
