import { roleLabel } from "@planit/shared";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { useActiveOrg } from "@/lib/org";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SectionCard } from "@/components/section-card";
import { UserAvatar } from "@/components/user-avatar";
import { dangerGhost, rowActions, rowClass, useMemberAction } from "./shared";

export function MemberList() {
  const { org, session, canManage, isOwner } = useActiveOrg();
  const run = useMemberAction();

  return (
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
  );
}
