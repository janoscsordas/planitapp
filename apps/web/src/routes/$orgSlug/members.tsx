import { createFileRoute } from "@tanstack/react-router";
import { FREE_MEMBER_LIMIT } from "@planit/shared";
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
  // The API's limit (FREE_MEMBER_LIMIT): members, plus pending invitations when inviting by email.
  const members = org.members.length;
  const pending = org.invitations.filter((i) => i.status === "pending" && new Date(i.expiresAt).getTime() > Date.now()).length;
  const full = members >= FREE_MEMBER_LIMIT;
  return (
    <div className="grid gap-6">
      <PageHeader title="Tagok" detail={`${members}/${FREE_MEMBER_LIMIT} tag`} />
      {canManage && <InviteForm organizationId={org.id} invitesLeft={Math.max(0, FREE_MEMBER_LIMIT - members - pending)} full={full} />}
      {canManage && <InviteLinksCard organizationId={org.id} isOwner={isOwner} full={full} />}
      <MemberList />
      {canManage && <PendingInvitations />}
    </div>
  );
}
