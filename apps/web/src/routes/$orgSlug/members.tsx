import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  INVITABLE_ROLES,
  INVITE_LINK_EXPIRY_OPTIONS,
  INVITE_LINK_MAX_USES_OPTIONS,
  inviteMemberSchema,
  roleLabel,
} from "@planit/shared";
import { api, inOrg, unwrap } from "@/lib/api";
import { cn, errorMessage } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { useActiveOrg } from "@/lib/org";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { SectionBody, SectionCard } from "@/components/section-card";
import { UserAvatar } from "@/components/user-avatar";

export const Route = createFileRoute("/$orgSlug/members")({
  component: MembersPage,
});

const roleOptions = INVITABLE_ROLES.map((r) => ({ value: r, label: roleLabel(r) }));

/** Full-width list row inside a SectionCard. */
const rowClass = "rounded-none border-0 border-b border-border px-6 last:border-b-0";
/** Buttons of a row: on their own line on phones, where they would squeeze the text. */
const rowActions = "max-sm:w-full max-sm:justify-end";
/** Why an invite link no longer works. */
const linkProblems = { revoked: "visszavonva", expired: "lejárt", used_up: "elérte a felhasználási korlátot" };
const dangerGhost = "text-destructive hover:text-destructive";

const formatDate = (date: string | Date) => new Date(date).toLocaleDateString("hu-HU");

function useRefreshOrg() {
  const { queryClient } = Route.useRouteContext();
  const { org } = useActiveOrg();
  return () => queryClient.invalidateQueries({ queryKey: ["organization", org.id] });
}

function MembersPage() {
  const { org, session, canManage, isOwner } = useActiveOrg();
  const refresh = useRefreshOrg();
  const pending = org.invitations.filter((i) => i.status === "pending");

  async function run(success: string, action: () => Promise<{ error: { message?: string } | null }>) {
    const { error } = await action();
    if (error) toast.error(errorMessage(error, "Valami hiba történt"));
    else toast.success(success);
    await refresh();
  }

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Tagok</h1>

      {canManage && <InviteForm organizationId={org.id} onInvited={refresh} />}
      {canManage && <InviteLinksCard organizationId={org.id} isOwner={isOwner} />}

      <SectionCard title={`Tagok (${org.members.length})`}>
        <ItemGroup>
          {org.members.map((m) => {
            const isSelf = m.userId === session.user.id;
            // Admins can manage regular members; only owners can touch admins/owners.
            const editable = !isSelf && canManage && (isOwner || m.role === "member");
            return (
              <Item key={m.id} role="listitem" size="sm" className={rowClass}>
                <ItemMedia>
                  <UserAvatar name={m.user.name} image={m.user.image} />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle>
                    {m.user.name} {isSelf && <span className="font-normal text-muted-foreground">(te)</span>}
                  </ItemTitle>
                  <ItemDescription className="truncate">{m.user.email}</ItemDescription>
                </ItemContent>
                <ItemActions className={cn(editable && rowActions)}>
                  {editable ? (
                    <>
                      <Select
                        value={m.role}
                        onValueChange={(role) =>
                          run(`${m.user.name} új szerepköre: ${roleLabel(role)}`, () =>
                            authClient.organization.updateMemberRole({ organizationId: org.id, memberId: m.id, role: role as "admin" | "member" | "owner" }),
                          )
                        }
                      >
                        <SelectTrigger size="sm" aria-label={`${m.user.name} szerepköre`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(isOwner ? ["owner", "admin", "member"] : ["member"]).map((r) => (
                            <SelectItem key={r} value={r}>
                              {roleLabel(r)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <ConfirmDialog
                        title={`Eltávolítod: ${m.user.name}?`}
                        description="Amíg újra meg nem hívják, nem fér hozzá a projekthez."
                        confirmLabel="Eltávolítás"
                        trigger={
                          <Button variant="ghost" size="sm" className={dangerGhost}>
                            Eltávolítás
                          </Button>
                        }
                        onConfirm={() => run(`${m.user.name} eltávolítva`, () => authClient.organization.removeMember({ organizationId: org.id, memberIdOrEmail: m.id }))}
                      />
                    </>
                  ) : (
                    <Badge variant="outline">
                      {roleLabel(m.role)}
                    </Badge>
                  )}
                </ItemActions>
              </Item>
            );
          })}
        </ItemGroup>
      </SectionCard>

      {canManage && pending.length > 0 && (
        <SectionCard title={`Függőben lévő meghívók (${pending.length})`}>
          <ItemGroup>
            {pending.map((inv) => (
              <Item key={inv.id} role="listitem" size="sm" className={rowClass}>
                <ItemContent className="min-w-0">
                  <ItemTitle>{inv.email}</ItemTitle>
                  <ItemDescription>
                    {roleLabel(inv.role)} · lejár: {formatDate(inv.expiresAt)}
                  </ItemDescription>
                </ItemContent>
                <ItemActions className={rowActions}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      run(`Meghívó újraküldve: ${inv.email}`, () =>
                        authClient.organization.inviteMember({ organizationId: org.id, email: inv.email, role: inv.role as "admin" | "member", resend: true }),
                      )
                    }
                  >
                    Újraküldés
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={dangerGhost}
                    onClick={() => run("Meghívó visszavonva", () => authClient.organization.cancelInvitation({ invitationId: inv.id }))}
                  >
                    Visszavonás
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </SectionCard>
      )}
    </div>
  );
}

function InviteForm({ organizationId, onInvited }: { organizationId: string; onInvited: () => Promise<unknown> }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  // Bumped to remount the role select after a successful invite: form.reset() can't reset it.
  const [formKey, setFormKey] = useState(0);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(inviteMemberSchema, formValues(form));
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    const { error } = await authClient.organization.inviteMember({ ...data, organizationId });
    setLoading(false);
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült elküldeni a meghívót"));
      return;
    }
    form.reset();
    setFormKey((k) => k + 1);
    toast.success(`Meghívó elküldve: ${data.email}`);
    await onInvited();
  }

  return (
    <SectionCard title="Tagok meghívása" description="E-mailben kapnak egy linket a csatlakozáshoz. A meghívó 48 óráig érvényes.">
      <SectionBody>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-start">
            <TextField label="E-mail-cím" name="email" type="email" placeholder="kollega@ceg.hu" error={errors.email} />
            <SelectField key={formKey} label="Szerepkör" name="role" options={roleOptions} defaultValue="member" />
            <LoadingButton type="submit" loading={loading} className="sm:mt-7">
              Meghívó küldése
            </LoadingButton>
          </div>
        </form>
      </SectionBody>
    </SectionCard>
  );
}

function InviteLinksCard({ organizationId, isOwner }: { organizationId: string; isOwner: boolean }) {
  const { queryClient } = Route.useRouteContext();
  const queryKey = ["invite-links", organizationId];
  const links = useQuery({ queryKey, queryFn: () => unwrap(api["invite-links"].$get({}, inOrg(organizationId))) });

  const create = useMutation({
    mutationFn: (form: FormData) =>
      unwrap(
        api["invite-links"].$post(
          {
            json: {
              role: form.get("role") as "admin" | "member",
              expiresInDays: form.get("expires") === "never" ? null : Number(form.get("expires")),
              maxUses: form.get("maxUses") === "unlimited" ? null : Number(form.get("maxUses")),
            },
          },
          inOrg(organizationId),
        ),
      ),
    onSuccess: async ({ link }) => {
      await queryClient.invalidateQueries({ queryKey });
      await copy(link.token, "Meghívólink létrehozva és kimásolva", "Meghívólink létrehozva");
    },
    onError: (error) => toast.error(errorMessage(error, "Nem sikerült létrehozni a linket")),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => unwrap(api["invite-links"][":id"].$delete({ param: { id } }, inOrg(organizationId))),
    onSuccess: async () => {
      toast.success("Meghívólink eltávolítva");
      await queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => toast.error(errorMessage(error, "Nem sikerült eltávolítani a linket")),
  });

  const urlFor = (token: string) => `${window.location.origin}/join/${token}`;
  /** `fallback` is the success message when the link couldn't be copied; without it, that's an error. */
  async function copy(token: string, success = "Meghívólink kimásolva", fallback?: string) {
    try {
      await navigator.clipboard.writeText(urlFor(token));
      toast.success(success);
    } catch {
      if (fallback) toast.success(fallback);
      else toast.error("Nem sikerült kimásolni a linket");
    }
  }

  // Admin links can only be created by owners (a leaked admin link hands out admin rights).
  const roles = (isOwner ? INVITABLE_ROLES : (["member"] as const)).map((r) => ({ value: r, label: roleLabel(r) }));

  return (
    <SectionCard title="Meghívólinkek" description="A link birtokában bejelentkezés után bárki csatlakozhat. Oszd meg a csapatoddal.">
      <SectionBody>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(new FormData(e.currentTarget));
          }}
          className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
        >
          <SelectField label="Szerepkör" name="role" options={roles} defaultValue="member" />
          <SelectField label="Lejárat" name="expires" options={INVITE_LINK_EXPIRY_OPTIONS} defaultValue="7" />
          <SelectField label="Használatok száma" name="maxUses" options={INVITE_LINK_MAX_USES_OPTIONS} defaultValue="unlimited" />
          <LoadingButton type="submit" loading={create.isPending}>
            Link létrehozása
          </LoadingButton>
        </form>
      </SectionBody>

      {links.data && links.data.links.length > 0 && (
        <ItemGroup className="border-t">
          {links.data.links.map((link) => (
            <Item key={link.id} role="listitem" size="sm" className={rowClass}>
              <ItemContent className="min-w-0">
                <p className={cn("truncate font-mono text-xs", link.problem && "text-muted-foreground line-through")}>
                  {urlFor(link.token)}
                </p>
                <ItemDescription>
                  {roleLabel(link.role)} · {link.uses}
                  {link.maxUses !== null ? `/${link.maxUses}` : ""} használat ·{" "}
                  {link.problem
                    ? linkProblems[link.problem]
                    : link.expiresAt
                      ? `lejár: ${formatDate(link.expiresAt)}`
                      : "nem jár le"}
                  {link.createdByName && ` · létrehozta: ${link.createdByName}`}
                </ItemDescription>
              </ItemContent>
              <ItemActions className={rowActions}>
                {!link.problem && (
                  <Button variant="outline" size="sm" onClick={() => copy(link.token)}>
                    Másolás
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className={dangerGhost}
                  disabled={revoke.isPending && revoke.variables === link.id}
                  onClick={() => revoke.mutate(link.id)}
                >
                  {link.problem ? "Eltávolítás" : "Visszavonás"}
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </SectionCard>
  );
}
