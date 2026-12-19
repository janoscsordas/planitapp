import { useEffect } from "react";
import { Outlet, createFileRoute, notFound, redirect, useMatches, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useRealtime } from "@/lib/realtime";
import { activeOrganizationQuery, organizationsQuery, requireSession, sessionQuery } from "@/lib/session";
import { Building2Icon, ChevronsUpDownIcon, PlusIcon, WifiOffIcon } from "lucide-react";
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
import { SidebarInset, SidebarMenuButton, SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { NotificationBell } from "@/components/notification-bell";
import { PageHeaderSlot } from "@/components/page-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserAvatar } from "@/components/user-avatar";
import { UserMenu } from "@/components/account/user-menu";

/**
 * Where the pages were before organizations got their own URLs, and before /orgs became /projects.
 * Bookmarks and /login?redirect=… can still have these.
 */
const OLD_PATHS = ["dashboard", "tasks", "issues", "chat", "members", "organization", "orgs"];

/**
 * Signed-in area of one organization, named by the URL (not by the session's active organization, which all
 * tabs share). Child routes can rely on `context.session` and `context.organizationId`, and have to pass the
 * latter to every organization-scoped request.
 */
export const Route = createFileRoute("/$orgSlug")({
  beforeLoad: async ({ context: { queryClient }, params: { orgSlug }, location, cause }) => {
    if (OLD_PATHS.includes(orgSlug)) throw redirect({ to: "/projects", replace: true });

    const session = await requireSession(queryClient, location.href);
    const findOrg = async (staleTime: "static" | 0) =>
      (await queryClient.query({ ...organizationsQuery, staleTime })).find((o) => o.slug === orgSlug);

    // The cached list may predate joining the organization or a change of its slug, so ask again before giving up.
    const org = (await findOrg("static")) ?? (await findOrg(0));
    if (!org) {
      // It was open until now: the user has been removed, or the organization deleted.
      if (cause === "stay") throw redirect({ to: "/projects", replace: true });
      throw notFound();
    }
    return { session, organizationId: org.id };
  },
  loader: ({ context: { queryClient, organizationId } }) => queryClient.query({ ...activeOrganizationQuery(organizationId), staleTime: "static" }),
  component: AppLayout,
});

function AppLayout() {
  const { session: initialSession, organizationId } = Route.useRouteContext();
  // Live session so profile edits (avatar, username) show up immediately.
  const session = useQuery(sessionQuery).data ?? initialSession;
  const { data: org } = useSuspenseQuery(activeOrganizationQuery(organizationId));

  const { offline } = useRealtime(organizationId);
  useFollowSlug(organizationId);

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={!document.cookie.includes("sidebar_state=false")}>
        <AppSidebar
          header={<OrgSwitcher activeId={org?.id ?? organizationId} activeName={org?.name} />}
          footer={<SidebarUserMenu user={session.user} />}
        />
        {/* Fixed-height panel (viewport minus the inset margins): only #app-scroll scrolls, so its border stays in view. */}
        <SidebarInset className="h-svh min-w-0 overflow-hidden md:h-[calc(100svh-1rem)] md:border">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger />
            <PageHeaderSlot />
            {offline && (
              <Badge variant="outline" role="status" className="text-muted-foreground">
                <WifiOffIcon /> Újracsatlakozás…
              </Badge>
            )}
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell />
              <ThemeToggle />
            </div>
          </header>
          <div id="app-scroll" data-scroll-restoration-id="app-scroll" className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] has-data-fill:overflow-hidden has-data-fill:[scrollbar-gutter:auto]">
            {/* Pages that need the full width (boards) mark themselves with data-wide, those that fill the whole area (chat) with data-fill. */}
            <div className="mx-auto w-full max-w-5xl px-4 has-data-wide:max-w-none pt-4 pb-12 sm:px-8 has-data-fill:h-full has-data-fill:max-w-none has-data-fill:p-0">
              {/* Keyed, so forms and filters don't carry over to another organization. */}
              <Outlet key={organizationId} />
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

/** The same page of another organization. Drops the search params, which can point to things of the current one. */
function useOpenSlug() {
  const navigate = useNavigate();
  const page = useMatches({ select: (matches) => matches.at(-1)!.fullPath }) as string;
  // A hibajegy belongs to the current organization: the other one's list instead.
  const to = (page.includes("$issueId") ? "/$orgSlug/issues" : page) as "/$orgSlug"; // or a page below it
  return (orgSlug: string, options?: { replace?: boolean; search?: true }) =>
    navigate({ to, params: { orgSlug }, search: {}, ...options });
}

/** Keeps the URL right when somebody changes the organization's slug while it's open. */
function useFollowSlug(organizationId: string) {
  const { orgSlug } = Route.useParams();
  const openSlug = useOpenSlug();
  const { data: slug } = useQuery({ ...organizationsQuery, select: (orgs) => orgs.find((o) => o.id === organizationId)?.slug });
  useEffect(() => {
    if (slug && slug !== orgSlug) void openSlug(slug, { replace: true, search: true });
  }, [slug]);
}

function OrgSwitcher({ activeId, activeName }: { activeId: string; activeName?: string }) {
  const navigate = useNavigate();
  const openSlug = useOpenSlug();
  const { data: orgs = [] } = useQuery(organizationsQuery);
  const name = activeName ?? orgs.find((o) => o.id === activeId)?.name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg" aria-label="Projekt váltása">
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
        <DropdownMenuLabel className="text-xs text-muted-foreground">Projektek</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={activeId}
          onValueChange={(id) => void openSlug(orgs.find((o) => o.id === id)!.slug)}
        >
          {orgs.map((o) => (
            <DropdownMenuRadioItem key={o.id} value={o.id}>
              {o.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate({ to: "/projects" })}>
          <Building2Icon /> Összes projekt
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate({ to: "/projects", search: { create: true } })}>
          <PlusIcon /> Új projekt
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

function SidebarUserMenu({ user }: { user: MenuUser }) {
  const { setOpenMobile } = useSidebar();
  return (
    <UserMenu
      side="top"
      align="start"
      onSelect={() => setOpenMobile(false)}
      trigger={
        <SidebarMenuButton size="lg" aria-label="Fiókmenü">
          <UserAvatar name={user.name} image={user.image} size="sm" />
          <span className="grid flex-1 leading-tight">
            <span className="truncate font-medium text-foreground">{user.name}</span>
            <span className="truncate text-xs">@{user.displayUsername ?? user.username}</span>
          </span>
          <ChevronsUpDownIcon />
        </SidebarMenuButton>
      }
    />
  );
}
