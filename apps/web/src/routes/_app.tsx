import { Link, Outlet, createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { useRealtime } from "@/lib/realtime";
import { activeOrganizationQuery, organizationsQuery, refreshAuth, requireSession, sessionQuery } from "@/lib/session";
import { ChevronsUpDownIcon, LogOutIcon, PlusIcon, SettingsIcon, WifiOffIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarInset, SidebarMenuButton, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserAvatar } from "@/components/user-avatar";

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
  loader: ({ context: { queryClient, organizationId } }) => queryClient.ensureQueryData(activeOrganizationQuery(organizationId)),
  component: AppLayout,
});

function AppLayout() {
  const { session: initialSession, organizationId } = Route.useRouteContext();
  // Live session so profile edits (avatar, username) show up immediately.
  const session = useQuery(sessionQuery).data ?? initialSession;
  const { data: org } = useSuspenseQuery(activeOrganizationQuery(organizationId));

  const { offline } = useRealtime(organizationId);

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={!document.cookie.includes("sidebar_state=false")}>
        <AppSidebar
          header={<OrgSwitcher activeId={org?.id ?? organizationId} activeName={org?.name} />}
          footer={<UserMenu user={session.user} />}
        />
        {/* Fixed-height panel (viewport minus the inset margins): only #app-scroll scrolls, so its border stays in view. */}
        <SidebarInset className="h-svh min-w-0 overflow-hidden md:h-[calc(100svh-1rem)] md:border">
          <header className="flex h-14 shrink-0 items-center gap-2 px-4">
            <SidebarTrigger />
            {offline && (
              <Badge variant="outline" role="status" className="text-muted-foreground">
                <WifiOffIcon /> Újracsatlakozás…
              </Badge>
            )}
            <div className="ml-auto">
              <ThemeToggle />
            </div>
          </header>
          <div id="app-scroll" data-scroll-restoration-id="app-scroll" className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
            {/* Pages that need the full width (boards) mark themselves with data-wide. */}
            <div className="mx-auto w-full max-w-5xl px-4 has-data-wide:max-w-none pt-4 pb-12 sm:px-8">
              <Outlet />
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

function OrgSwitcher({ activeId, activeName }: { activeId: string; activeName?: string }) {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const navigate = useNavigate();
  const { data: orgs = [] } = useQuery(organizationsQuery);
  const name = activeName ?? orgs.find((o) => o.id === activeId)?.name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg" aria-label="Szervezet váltása">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary font-semibold text-primary-foreground" aria-hidden>
            {name?.[0]?.toUpperCase()}
          </span>
          <span className="grid flex-1 leading-tight">
            <span className="truncate font-medium text-foreground">{name}</span>
            <span className="truncate text-xs">PlanitApp</span>
          </span>
          <ChevronsUpDownIcon />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Szervezetek</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={activeId}
          onValueChange={async (organizationId) => {
            await authClient.organization.setActive({ organizationId });
            queryClient.clear(); // all cached data is org-scoped
            await router.invalidate();
          }}
        >
          {orgs.map((o) => (
            <DropdownMenuRadioItem key={o.id} value={o.id}>
              {o.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate({ to: "/onboarding" })}>
          <PlusIcon /> Új szervezet
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface MenuUser {
  name: string;
  image?: string | null;
  username?: string | null;
  displayUsername?: string | null;
}

function UserMenu({ user }: { user: MenuUser }) {
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();

  async function signOut() {
    await authClient.signOut();
    await refreshAuth(queryClient);
    queryClient.clear();
    await navigate({ to: "/login" });
    toast.success("Kijelentkeztél");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg" aria-label="Fiókmenü">
          <UserAvatar name={user.name} image={user.image} size="sm" />
          <span className="grid flex-1 leading-tight">
            <span className="truncate font-medium text-foreground">{user.name}</span>
            <span className="truncate text-xs">@{user.displayUsername ?? user.username}</span>
          </span>
          <ChevronsUpDownIcon />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-52">
        <DropdownMenuItem asChild>
          <Link to="/settings">
            <SettingsIcon /> Fiókbeállítások
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={signOut}>
          <LogOutIcon /> Kijelentkezés
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
