import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import type { OrgRole } from "@planit/shared";
import { activeOrganizationQuery, sessionQuery } from "./session";

const appRoute = getRouteApi("/$orgSlug");

/** The organization in the URL + the current user's role in it. Only usable under the /$orgSlug layout. */
export function useActiveOrg() {
  const { session: initialSession, organizationId } = appRoute.useRouteContext();
  const session = useQuery(sessionQuery).data ?? initialSession;
  const { data: org } = useSuspenseQuery(activeOrganizationQuery(organizationId));
  const role = (org?.members.find((m) => m.userId === session.user.id)?.role ?? "member") as OrgRole;
  return {
    org: org!,
    session,
    role,
    canManage: role === "owner" || role === "admin",
    isOwner: role === "owner",
  };
}
