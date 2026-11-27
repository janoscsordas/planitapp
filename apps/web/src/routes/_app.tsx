import { Link, Outlet, createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";
import { activeOrganizationQuery, organizationsQuery, refreshAuth, requireSession, sessionQuery } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/avatar";

/**
 * Signed-in area. Guarantees a session AND an active organization the user belongs to;
 * child routes can rely on `context.session` and `context.organizationId`.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context: { queryClient }, location }) => {
    let session = await requireSession(queryClient, location.href);
    const orgs = await queryClient.ensureQueryData(organizationsQuery);

    let organizationId = session.session.activeOrganizationId;
    if (!organizationId || !orgs.some((o) => o.id === organizationId)) {
      const first = orgs[0];
      if (!first) throw redirect({ to: "/onboarding" });
      await authClient.organization.setActive({ organizationId: first.id });
      session = (await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 }))!;
      organizationId = first.id;
    }

    return { session, organizationId };
  },
  loader: ({ context: { queryClient, organizationId } }) =>
    queryClient.ensureQueryData(activeOrganizationQuery(organizationId)),
  component: AppLayout,
});

function AppLayout() {
  const { session: initialSession, organizationId } = Route.useRouteContext();
  // Live session so profile edits (avatar, username) show up immediately.
  const session = useQuery(sessionQuery).data ?? initialSession;
  const { data: org } = useSuspenseQuery(activeOrganizationQuery(organizationId));

  return (
    <div className="min-h-dvh">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
          <Link to="/dashboard" className="font-bold tracking-tight">
            PlanitApp
          </Link>
          <OrgSwitcher activeId={org?.id ?? organizationId} />
          <nav className="flex gap-1 text-sm">
            {(
              [
                ["/dashboard", "Dashboard"],
                ["/members", "Members"],
                ["/organization", "Organization"],
                ["/settings", "Account"],
              ] as const
            ).map(([to, label]) => (
              <Link
                key={to}
                to={to}
                className="rounded-md px-3 py-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                activeProps={{ className: "bg-zinc-100 !text-zinc-900 font-medium" }}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <Link to="/settings" className="flex items-center gap-2 rounded-full text-sm text-zinc-600 hover:text-zinc-900" title="Account settings">
              <Avatar name={session.user.name} image={session.user.image} size="sm" />
              <span className="hidden sm:inline">@{session.user.displayUsername ?? session.user.username}</span>
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

function OrgSwitcher({ activeId }: { activeId: string }) {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const navigate = useNavigate();
  const { data: orgs = [] } = useQuery(organizationsQuery);

  return (
    <select
      aria-label="Switch organization"
      value={activeId}
      className="h-8 rounded-md border border-zinc-300 bg-white px-2 text-sm"
      onChange={async (e) => {
        if (e.target.value === "__new") return navigate({ to: "/onboarding" });
        await authClient.organization.setActive({ organizationId: e.target.value });
        queryClient.clear(); // all cached data is org-scoped
        await router.invalidate();
      }}
    >
      {orgs.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
      <option value="__new">+ New organization</option>
    </select>
  );
}

function SignOutButton() {
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  return (
    <Button
      variant="ghost"
      className="h-8 px-3"
      onClick={async () => {
        await authClient.signOut();
        await refreshAuth(queryClient);
        queryClient.clear();
        await navigate({ to: "/login" });
      }}
    >
      Sign out
    </Button>
  );
}
