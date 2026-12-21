import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FREE_MEMBER_LIMIT, INVITABLE_ROLES, INVITE_LINK_EXPIRY_OPTIONS, INVITE_LINK_MAX_USES_OPTIONS, roleLabel } from "@planit/shared";
import { api, inOrg, unwrap } from "@/lib/api";
import { cn, errorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup } from "@/components/ui/item";
import { SelectField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { SectionBody, SectionCard } from "@/components/section-card";
import { StatusAlert } from "@/components/status-alert";
import { dangerGhost, formatDate, rowActions, rowClass } from "./shared";

/** Why an invite link no longer works. */
const linkProblems = { revoked: "visszavonva", expired: "lejárt", used_up: "elérte a felhasználási korlátot" };

export function InviteLinksCard({ organizationId, isOwner, full }: { organizationId: string; isOwner: boolean; full: boolean }) {
  const queryClient = useQueryClient();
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
        {full ? (
          <StatusAlert tone="info">
            A projekt betelt (legfeljebb {FREE_MEMBER_LIMIT} tag), ezért a meghívólinkekkel most senki sem tud csatlakozni. Ha valaki kilép
            vagy eltávolítod, a linkek újra működnek.
          </StatusAlert>
        ) : (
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
        )}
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
