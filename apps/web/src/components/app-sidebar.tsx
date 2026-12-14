import { Link, useMatchRoute, useParams } from "@tanstack/react-router";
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
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { homeNav, manageNav, workspaceNav } from "@/lib/nav";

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
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
