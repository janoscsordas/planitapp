import { createFileRoute } from "@tanstack/react-router";
import { useActiveOrg } from "@/lib/org";
import { InviteForm } from "@/components/members/invite-form";
import { InviteLinksCard } from "@/components/members/invite-links-card";
import { MemberList } from "@/components/members/member-list";
import { PendingInvitations } from "@/components/members/pending-invitations";
import { PageHeader } from "@/components/page-header";

export const Route = createFileRoute("/$orgSlug/members")({
  component: MembersPage,
});

function MembersPage() {
  const { org, canManage, isOwner } = useActiveOrg();
  return (
    <div className="grid gap-6">
      <PageHeader title="Tagok" detail={`${org.members.length} tag`} />
      {canManage && <InviteForm organizationId={org.id} />}
      {canManage && <InviteLinksCard organizationId={org.id} isOwner={isOwner} />}
      <MemberList />
      {canManage && <PendingInvitations />}
    </div>
  );
}
