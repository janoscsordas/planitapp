import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { AccountSettingsDialog, isSettingsSection, type SettingsSection } from "@/components/account/account-settings-dialog";
import { NotFound } from "@/components/not-found";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  /** `settings` opens that section of the account settings dialog on top of any page. */
  validateSearch: ({ settings }: Record<string, unknown>): { settings?: SettingsSection } =>
    isSettingsSection(settings) ? { settings } : {},
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  const { settings } = Route.useSearch();
  return (
    <>
      <Outlet />
      <AccountSettingsDialog section={settings} />
    </>
  );
}
