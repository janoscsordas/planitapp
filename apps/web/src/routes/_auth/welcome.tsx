import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { profileSetupSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, type FieldErrors } from "@/lib/form";
import { refreshAuth, requireSession, safeRedirect, sessionQuery } from "@/lib/session";
import { useUsernameCheck } from "@/lib/use-username-check";
import { AuthPage } from "@/components/auth/auth-page";
import { FieldGroup } from "@/components/ui/field";
import { TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import { AvatarPicker } from "@/components/user-avatar";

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
      if (error.code === "USERNAME_IS_ALREADY_TAKEN") setErrors({ username: "Ez a felhasználónév már foglalt" });
      else setFormError(errorMessage(error, "Nem sikerült menteni a profilod"));
      return;
    }
    await refreshAuth(queryClient);
    await navigate({ to: safeRedirect(search.redirect) });
    toast.success("Minden készen áll!");
  }

  return (
    <AuthPage title="Fiók beállítása" description="Így fognak látni a csapattársaid.">
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup className="gap-5">
          {formError && <StatusAlert>{formError}</StatusAlert>}
          <AvatarPicker
            name={name || session.user.email}
            image={session.user.image}
            onChange={() => queryClient.invalidateQueries({ queryKey: ["session"] })}
          />
          <TextField label="Teljes név" placeholder="Kovács Anna" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
          <TextField
            label="Felhasználónév"
            placeholder="kovacsanna"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={errors.username ?? (check.status === "taken" || check.status === "invalid" ? check.message : undefined)}
            hint={
              check.status === "checking"
                ? "Ellenőrzés…"
                : check.status === "available"
                  ? `✓ @${username.trim().toLowerCase()} szabad`
                  : "Ezzel említhetnek meg a csapattársaid. Ékezet nélküli betű, szám, _ és . lehet benne."
            }
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
          />
          <LoadingButton type="submit" loading={loading} disabled={check.status === "checking"}>
            Tovább
          </LoadingButton>
        </FieldGroup>
      </form>
    </AuthPage>
  );
}
