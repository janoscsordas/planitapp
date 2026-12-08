import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext, Link } from "@tanstack/react-router";
import { AccountSettingsDialog, isSettingsSection, type SettingsSection } from "@/components/account-settings-dialog";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  /** `settings` opens that section of the account settings dialog on top of any page. */
  validateSearch: ({ settings }: Record<string, unknown>): { settings?: SettingsSection } =>
    isSettingsSection(settings) ? { settings } : {},
  component: RootLayout,
  notFoundComponent: () => (
    <div className="grid min-h-dvh place-items-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyDescription>404</EmptyDescription>
          <EmptyTitle>
            <h1>Az oldal nem található</h1>
          </EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link to="/">Vissza a kezdőlapra</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  ),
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
