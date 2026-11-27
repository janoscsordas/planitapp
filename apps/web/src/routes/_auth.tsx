import { Link, Outlet, createFileRoute } from "@tanstack/react-router";

/** Centered single-card layout shared by sign-in, sign-up, onboarding and email landing pages. */
export const Route = createFileRoute("/_auth")({
  component: () => (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <Link to="/" className="mb-8 text-lg font-bold tracking-tight">
        PlanitApp
      </Link>
      <div className="w-full max-w-sm">
        <Outlet />
      </div>
    </div>
  ),
});
