import { Suspense, lazy, useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { isSettingsSection, type SettingsSection } from "@/components/account/settings-sections";
import { NotFound } from "@/components/not-found";

// Most visits never open it, and it brings the image cropper, tabs, selects and sliders with it.
const AccountSettingsDialog = lazy(() =>
  import("@/components/account/account-settings-dialog").then((m) => ({ default: m.AccountSettingsDialog })),
);

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  /** `settings` opens that section of the account settings dialog on top of any page. */
  validateSearch: ({ settings }: Record<string, unknown>): { settings?: SettingsSection } =>
    isSettingsSection(settings) ? { settings } : {},
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  const { settings } = Route.useSearch();
  // Stays mounted once opened, so it can animate closed.
  const [wanted, setWanted] = useState(false);
  if (settings && !wanted) setWanted(true);
  return (
    <>
      <Outlet />
      {wanted && (
        <Suspense fallback={null}>
          <AccountSettingsDialog section={settings} />
        </Suspense>
      )}
    </>
  );
}
