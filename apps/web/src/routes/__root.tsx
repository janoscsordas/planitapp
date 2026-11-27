import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext, Link } from "@tanstack/react-router";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => <Outlet />,
  notFoundComponent: () => (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p className="text-sm font-medium text-zinc-500">404</p>
        <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
        <Link to="/" className="mt-4 inline-block text-sm font-medium underline">
          Go home
        </Link>
      </div>
    </div>
  ),
});
