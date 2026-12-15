import { roleLabel } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { useActiveOrg } from "@/lib/org";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { SectionCard } from "@/components/section-card";
import { dangerGhost, formatDate, rowActions, rowClass, useMemberAction } from "./shared";

export function PendingInvitations() {
  const { org } = useActiveOrg();
  const run = useMemberAction();
  const pending = org.invitations.filter((i) => i.status === "pending");
  if (pending.length === 0) return null;

  return (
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
  );
}
