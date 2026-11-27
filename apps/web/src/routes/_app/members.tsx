import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  INVITABLE_ROLES,
  INVITE_LINK_ERRORS,
  INVITE_LINK_EXPIRY_OPTIONS,
  INVITE_LINK_MAX_USES_OPTIONS,
  inviteMemberSchema,
} from "@planit/shared";
import { api, unwrap } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { Avatar } from "@/components/avatar";
import { authClient } from "@/lib/auth-client";
import { useActiveOrg } from "@/lib/org";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export const Route = createFileRoute("/_app/members")({
  component: MembersPage,
});

const roleOptions = INVITABLE_ROLES.map((r) => ({ value: r, label: r[0]!.toUpperCase() + r.slice(1) }));

function useRefreshOrg() {
  const { queryClient } = Route.useRouteContext();
  const { org } = useActiveOrg();
  return () => queryClient.invalidateQueries({ queryKey: ["organization", org.id] });
}

function MembersPage() {
  const { org, session, canManage, isOwner } = useActiveOrg();
  const refresh = useRefreshOrg();
  const [error, setError] = useState<string | null>(null);
  const pending = org.invitations.filter((i) => i.status === "pending");

  async function run(action: () => Promise<{ error: { message?: string } | null }>) {
    setError(null);
    const { error } = await action();
    if (error) setError(error.message ?? "Something went wrong");
    await refresh();
  }

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Members</h1>
      {error && <Alert>{error}</Alert>}

      {canManage && <InviteForm onInvited={refresh} />}
      {canManage && <InviteLinksCard organizationId={org.id} isOwner={isOwner} />}

      <Card>
        <CardHeader title={`Members (${org.members.length})`} />
        <ul className="divide-y divide-zinc-100">
          {org.members.map((m) => {
            const isSelf = m.userId === session.user.id;
            // Admins can manage regular members; only owners can touch admins/owners.
            const editable = !isSelf && canManage && (isOwner || m.role === "member");
            return (
              <li key={m.id} className="flex items-center gap-4 py-3">
                <Avatar name={m.user.name} image={m.user.image} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {m.user.name} {isSelf && <span className="text-zinc-400">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-zinc-500">{m.user.email}</p>
                </div>
                {editable ? (
                  <>
                    <select
                      aria-label={`Role for ${m.user.name}`}
                      value={m.role}
                      className="h-8 rounded-md border border-zinc-300 bg-white px-2 text-sm"
                      onChange={(e) =>
                        run(() => authClient.organization.updateMemberRole({ memberId: m.id, role: e.target.value as "admin" | "member" | "owner" }))
                      }
                    >
                      {(isOwner ? ["owner", "admin", "member"] : ["member"]).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="ghost"
                      className="h-8 px-3 text-red-600"
                      onClick={() => {
                        if (confirm(`Remove ${m.user.name} from ${org.name}?`))
                          run(() => authClient.organization.removeMember({ memberIdOrEmail: m.id }));
                      }}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600">{m.role}</span>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {canManage && pending.length > 0 && (
        <Card>
          <CardHeader title={`Pending invitations (${pending.length})`} />
          <ul className="divide-y divide-zinc-100">
            {pending.map((inv) => (
              <li key={inv.id} className="flex items-center gap-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{inv.email}</p>
                  <p className="text-xs text-zinc-500">
                    {inv.role} · expires {new Date(inv.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  className="h-8 px-3"
                  onClick={() => run(() => authClient.organization.inviteMember({ email: inv.email, role: inv.role as "admin" | "member", resend: true }))}
                >
                  Resend
                </Button>
                <Button
                  variant="ghost"
                  className="h-8 px-3 text-red-600"
                  onClick={() => run(() => authClient.organization.cancelInvitation({ invitationId: inv.id }))}
                >
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function InviteForm({ onInvited }: { onInvited: () => Promise<unknown> }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(inviteMemberSchema, formValues(form));
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    setStatus(null);
    const { error } = await authClient.organization.inviteMember(data);
    setLoading(false);
    if (error) {
      setStatus({ tone: "error", text: error.message ?? "Could not send invitation" });
      return;
    }
    form.reset();
    setStatus({ tone: "success", text: `Invitation sent to ${data.email}` });
    await onInvited();
  }

  return (
    <Card>
      <CardHeader title="Invite people" description="They'll get an email with a link to join. Invitations expire after 48 hours." />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {status && <Alert tone={status.tone}>{status.text}</Alert>}
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-start">
          <Field label="Email" name="email" type="email" placeholder="teammate@company.com" error={errors.email} />
          <Select label="Role" name="role" options={roleOptions} defaultValue="member" />
          <Button type="submit" loading={loading} className="sm:mt-[1.625rem]">
            Send invite
          </Button>
        </div>
      </form>
    </Card>
  );
}

function InviteLinksCard({ organizationId, isOwner }: { organizationId: string; isOwner: boolean }) {
  const { queryClient } = Route.useRouteContext();
  const queryKey = ["invite-links", organizationId];
  const links = useQuery({ queryKey, queryFn: () => unwrap(api["invite-links"].$get()) });
  const [copied, setCopied] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (form: FormData) =>
      unwrap(
        api["invite-links"].$post({
          json: {
            role: form.get("role") as "admin" | "member",
            expiresInDays: form.get("expires") === "never" ? null : Number(form.get("expires")),
            maxUses: form.get("maxUses") === "unlimited" ? null : Number(form.get("maxUses")),
          },
        }),
      ),
    onSuccess: async ({ link }) => {
      await queryClient.invalidateQueries({ queryKey });
      await copy(link.token);
    },
  });

  const revoke = useMutation({
    mutationFn: (id: string) => unwrap(api["invite-links"][":id"].$delete({ param: { id } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const urlFor = (token: string) => `${window.location.origin}/join/${token}`;
  async function copy(token: string) {
    await navigator.clipboard.writeText(urlFor(token)).catch(() => {});
    setCopied(token);
    setTimeout(() => setCopied((c) => (c === token ? null : c)), 2000);
  }

  // Admin links can only be created by owners (a leaked admin link hands out admin rights).
  const roles = (isOwner ? INVITABLE_ROLES : (["member"] as const)).map((r) => ({ value: r, label: r[0]!.toUpperCase() + r.slice(1) }));
  const mutationError = create.error ?? revoke.error;

  return (
    <Card>
      <CardHeader title="Invite links" description="Anyone with the link can join after signing in. Share it in your team chat." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(new FormData(e.currentTarget));
        }}
        className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      >
        <Select label="Role" name="role" options={roles} defaultValue="member" />
        <Select label="Expires after" name="expires" options={INVITE_LINK_EXPIRY_OPTIONS} defaultValue="7" />
        <Select label="Max uses" name="maxUses" options={INVITE_LINK_MAX_USES_OPTIONS} defaultValue="unlimited" />
        <Button type="submit" loading={create.isPending}>
          Create link
        </Button>
      </form>
      {mutationError && (
        <div className="mt-4">
          <Alert>{errorMessage(mutationError)}</Alert>
        </div>
      )}

      {links.data && links.data.links.length > 0 && (
        <ul className="mt-5 divide-y divide-zinc-100 border-t border-zinc-100">
          {links.data.links.map((link) => (
            <li key={link.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1">
                <p className={link.problem ? "truncate font-mono text-xs text-zinc-400 line-through" : "truncate font-mono text-xs"}>
                  {urlFor(link.token)}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {link.role} · {link.uses}
                  {link.maxUses !== null ? `/${link.maxUses}` : ""} used ·{" "}
                  {link.problem
                    ? INVITE_LINK_ERRORS[link.problem].replace("This invite link ", "").replace(/\.$/, "")
                    : link.expiresAt
                      ? `expires ${new Date(link.expiresAt).toLocaleDateString()}`
                      : "never expires"}
                  {link.createdByName && ` · by ${link.createdByName}`}
                </p>
              </div>
              {!link.problem && (
                <Button variant="secondary" className="h-8 px-3" onClick={() => copy(link.token)}>
                  {copied === link.token ? "Copied!" : "Copy"}
                </Button>
              )}
              <Button
                variant="ghost"
                className="h-8 px-3 text-red-600"
                disabled={revoke.isPending && revoke.variables === link.id}
                onClick={() => revoke.mutate(link.id)}
              >
                {link.problem ? "Remove" : "Revoke"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
