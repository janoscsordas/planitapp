import { createFileRoute } from "@tanstack/react-router";
import { useActiveOrg } from "@/lib/org";
import { InviteForm } from "@/components/members/invite-form";
import { InviteLinksCard } from "@/components/members/invite-links-card";
import { MemberList } from "@/components/members/member-list";
import { PendingInvitations } from "@/components/members/pending-invitations";

export const Route = createFileRoute("/$orgSlug/members")({
  component: MembersPage,
});

function MembersPage() {
  const { org, canManage, isOwner } = useActiveOrg();
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Tagok</h1>

      {canManage && <InviteForm organizationId={org.id} />}
      {canManage && <InviteLinksCard organizationId={org.id} isOwner={isOwner} />}
      <MemberList />
      {canManage && <PendingInvitations />}
    </div>
  );
}
