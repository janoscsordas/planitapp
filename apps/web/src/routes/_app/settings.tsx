import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { PASSWORD_MIN_LENGTH, emailSchema, passwordSchema, profileSetupSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { useActiveOrg } from "@/lib/org";
import { useUsernameCheck } from "@/lib/use-username-check";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { Card, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { AvatarPicker } from "@/components/avatar";

const accountsQuery = queryOptions({
  queryKey: ["accounts"],
  queryFn: async () => {
    const { data, error } = await authClient.listAccounts();
    if (error) throw error;
    return data;
  },
});

export const Route = createFileRoute("/_app/settings")({
  loader: ({ context }) => context.queryClient.ensureQueryData(accountsQuery),
  component: AccountSettingsPage,
});

type Status = { tone: "error" | "success" | "info"; text: string } | null;

function StatusAlert({ status }: { status: Status }) {
  return status ? <Alert tone={status.tone}>{status.text}</Alert> : null;
}

function AccountSettingsPage() {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const hasPassword = accounts.some((a) => a.providerId === "credential");
  const github = accounts.find((a) => a.providerId === "github");

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Account</h1>
      <ProfileCard />
      <EmailCard />
      {hasPassword ? <ChangePasswordCard /> : <SetPasswordCard />}
      <ConnectionsCard githubAccountId={github?.id} canUnlink={accounts.length > 1} />
      <DeleteAccountCard />
    </div>
  );
}

function ProfileCard() {
  const { session } = useActiveOrg();
  const { queryClient } = Route.useRouteContext();
  const [name, setName] = useState(session.user.name);
  const [username, setUsername] = useState(session.user.displayUsername ?? session.user.username ?? "");
  const check = useUsernameCheck(username, session.user.username);
  const [status, setStatus] = useState<Status>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(profileSetupSchema, { name, username });
    setErrors(errors ?? {});
    if (!data) return;
    if (check.status === "taken") return setErrors({ username: check.message });

    setLoading(true);
    const usernameChanged = data.username !== (session.user.displayUsername ?? session.user.username);
    const { error } = await authClient.updateUser({
      name: data.name,
      ...(usernameChanged ? { username: data.username, displayUsername: data.username } : {}),
    });
    setLoading(false);
    if (error?.code === "USERNAME_IS_ALREADY_TAKEN") return setErrors({ username: "That username is taken" });
    setStatus(error ? { tone: "error", text: error.message ?? "Could not save" } : { tone: "success", text: "Saved" });
    if (!error) await queryClient.invalidateQueries({ queryKey: ["session"] });
  }

  return (
    <Card>
      <CardHeader title="Profile" />
      <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
        <StatusAlert status={status} />
        <AvatarPicker
          name={session.user.name}
          image={session.user.image}
          onChange={() => queryClient.invalidateQueries({ queryKey: ["session"] })}
        />
        <Field label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
        <Field
          label="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={errors.username ?? (check.status === "taken" || check.status === "invalid" ? check.message : undefined)}
          hint={check.status === "checking" ? "Checking…" : "You can also sign in with your username."}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
        <Button type="submit" loading={loading} disabled={check.status === "checking"} className="justify-self-start">
          Save
        </Button>
      </form>
    </Card>
  );
}

function EmailCard() {
  const { session } = useActiveOrg();
  const [status, setStatus] = useState<Status>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(z.object({ newEmail: emailSchema }), formValues(form));
    setErrors(errors ?? {});
    if (!data) return;
    if (data.newEmail === session.user.email) {
      setErrors({ newEmail: "That's already your email" });
      return;
    }
    setLoading(true);
    const { error } = await authClient.changeEmail({
      newEmail: data.newEmail,
      callbackURL: "/email-verified?next=/settings",
    });
    setLoading(false);
    if (error) {
      setStatus({ tone: "error", text: error.message ?? "Could not change email" });
      return;
    }
    form.reset();
    setStatus({
      tone: "info",
      text: session.user.emailVerified
        ? `Check ${session.user.email} to approve the change. We'll then send a verification link to ${data.newEmail}.`
        : `Check ${data.newEmail} for a verification link.`,
    });
  }

  return (
    <Card>
      <CardHeader
        title="Email"
        description={
          <>
            Current: <strong className="text-zinc-700">{session.user.email}</strong>{" "}
            {session.user.emailVerified ? "· verified" : "· not verified"}
          </>
        }
      />
      <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
        <StatusAlert status={status} />
        <Field label="New email" name="newEmail" type="email" autoComplete="email" error={errors.newEmail} />
        <Button type="submit" loading={loading} className="justify-self-start">
          Change email
        </Button>
      </form>
    </Card>
  );
}

const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password"), newPassword: passwordSchema, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

function ChangePasswordCard() {
  const [status, setStatus] = useState<Status>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(changePasswordSchema, formValues(form));
    setErrors(errors ?? {});
    if (!data) return;
    setLoading(true);
    const { error } = await authClient.changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
      revokeOtherSessions: true,
    });
    setLoading(false);
    if (error) {
      setStatus({ tone: "error", text: error.message ?? "Could not change password" });
      return;
    }
    form.reset();
    setStatus({ tone: "success", text: "Password changed. Other devices have been signed out." });
  }

  return (
    <Card>
      <CardHeader title="Password" />
      <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
        <StatusAlert status={status} />
        <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" error={errors.currentPassword} />
        <Field
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          error={errors.newPassword}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        />
        <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" error={errors.confirm} />
        <Button type="submit" loading={loading} className="justify-self-start">
          Change password
        </Button>
      </form>
    </Card>
  );
}

/** GitHub-only users have no password; a reset link lets them add one. */
function SetPasswordCard() {
  const { session } = useActiveOrg();
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(false);

  return (
    <Card>
      <CardHeader title="Password" description="You sign in with GitHub. Add a password to also sign in with your email." />
      <div className="grid max-w-md gap-4">
        <StatusAlert status={status} />
        <Button
          variant="secondary"
          loading={loading}
          className="justify-self-start"
          onClick={async () => {
            setLoading(true);
            const { error } = await authClient.requestPasswordReset({ email: session.user.email, redirectTo: "/reset-password" });
            setLoading(false);
            setStatus(
              error
                ? { tone: "error", text: error.message ?? "Could not send email" }
                : { tone: "info", text: `We sent a link to ${session.user.email} to set your password.` },
            );
          }}
        >
          Email me a link to set a password
        </Button>
      </div>
    </Card>
  );
}

function ConnectionsCard({ githubAccountId, canUnlink }: { githubAccountId?: string; canUnlink: boolean }) {
  const githubLinked = !!githubAccountId;
  const { queryClient } = Route.useRouteContext();
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(false);

  return (
    <Card>
      <CardHeader title="Connected accounts" />
      <div className="grid max-w-md gap-4">
        <StatusAlert status={status} />
        <div className="flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3">
          <div>
            <p className="text-sm font-medium">GitHub</p>
            <p className="text-xs text-zinc-500">{githubLinked ? "Connected" : "Not connected"}</p>
          </div>
          {githubLinked ? (
            <Button
              variant="secondary"
              className="h-8"
              loading={loading}
              disabled={!canUnlink}
              title={canUnlink ? undefined : "Add a password first so you can still sign in"}
              onClick={async () => {
                setLoading(true);
                const { error } = await authClient.unlinkAccount({ accountId: githubAccountId! });
                setLoading(false);
                if (error) setStatus({ tone: "error", text: error.message ?? "Could not disconnect" });
                await queryClient.invalidateQueries({ queryKey: ["accounts"] });
              }}
            >
              Disconnect
            </Button>
          ) : (
            <Button
              variant="secondary"
              className="h-8"
              loading={loading}
              onClick={async () => {
                setLoading(true);
                const { error } = await authClient.linkSocial({ provider: "github", callbackURL: "/settings" });
                if (error) {
                  setLoading(false);
                  setStatus({ tone: "error", text: error.message ?? "GitHub is not available" });
                }
              }}
            >
              Connect
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function DeleteAccountCard() {
  const { session } = useActiveOrg();
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(false);

  return (
    <Card className="border-red-200">
      <CardHeader
        title="Delete account"
        description="Permanently delete your account. You must delete or transfer any organization you own first."
      />
      <div className="grid max-w-md gap-4">
        <StatusAlert status={status} />
        <Button
          variant="danger"
          loading={loading}
          className="justify-self-start"
          onClick={async () => {
            if (!confirm("Delete your account? We'll email you a confirmation link.")) return;
            setLoading(true);
            const { error } = await authClient.deleteUser({ callbackURL: "/account-deleted" });
            setLoading(false);
            setStatus(
              error
                ? { tone: "error", text: error.message ?? "Could not delete account" }
                : { tone: "info", text: `Check ${session.user.email} to confirm the deletion.` },
            );
          }}
        >
          Delete account
        </Button>
      </div>
    </Card>
  );
}
