import { Link, useMatchRoute, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { unreadQuery } from "@/lib/messages";
import { homeNav, manageNav, workspaceNav } from "@/lib/nav";
import { useActiveOrg } from "@/lib/org";

type NavItem = typeof homeNav | (typeof workspaceNav)[number] | (typeof manageNav)[number];

export function AppSidebar({ header, footer }: { header: ReactNode; footer: ReactNode }) {
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>{header}</SidebarHeader>
      <SidebarContent>
        <NavGroup items={[homeNav]} />
        <NavGroup label="Munkaterület" items={workspaceNav} />
        <NavGroup label="Kezelés" items={manageNav} />
      </SidebarContent>
      <SidebarFooter>{footer}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function NavGroup({ label, items }: { label?: string; items: readonly NavItem[] }) {
  const params = useParams({ from: "/$orgSlug" });
  const matchRoute = useMatchRoute();
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ to, label, icon: Icon }) => {
            // Every page is below the home page, so that one only matches exactly.
            const active = !!matchRoute({ to, params, fuzzy: to !== homeNav.to });
            return (
              <SidebarMenuItem key={to}>
                <SidebarMenuButton asChild isActive={active} tooltip={label}>
                  <Link to={to} params={params} onClick={() => setOpenMobile(false)}>
                    <Icon className={active ? "text-brand" : undefined} />
                    <span>{label}</span>
                  </Link>
                </SidebarMenuButton>
                {to === "/$orgSlug/chat" && <UnreadBadge />}
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function UnreadBadge() {
  const { org } = useActiveOrg();
  const { data: unread = 0 } = useQuery(unreadQuery(org.id));
  if (unread === 0) return null;
  return (
    <>
      <SidebarMenuBadge className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground">
        {unread > 99 ? "99+" : unread}
        <span className="sr-only">olvasatlan üzenet</span>
      </SidebarMenuBadge>
      {/* Instead of the number while the sidebar is collapsed to icons. */}
      <span aria-hidden className="pointer-events-none absolute top-1 right-1 hidden size-2 rounded-full bg-brand group-data-[collapsible=icon]:block" />
    </>
  );
}
