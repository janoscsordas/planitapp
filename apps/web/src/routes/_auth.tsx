import { Link, Outlet, createFileRoute, useMatch } from "@tanstack/react-router";
import { CookieNotice } from "@/components/cookie-notice";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { HeaderUserMenu } from "@/components/account/user-menu";
import { cn } from "@/lib/utils";

/** Split layout shared by sign-in, sign-up, onboarding and email landing pages. */
export const Route = createFileRoute("/_auth")({
  component: () => (
    <>
      <div className="grid min-h-dvh lg:grid-cols-[minmax(28rem,2fr)_3fr]">
        <div className="flex flex-col border-r bg-background">
          <header className="flex items-center justify-between px-6 py-5">
            <Link to="/">
              <Logo />
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <OnboardingUserMenu />
            </div>
          </header>
          <main className="flex flex-1 items-center justify-center px-6 py-10">
            <div className="w-full max-w-sm">
              <Outlet />
            </div>
          </main>
        </div>
        <BrandPanel />
      </div>
      <CookieNotice />
    </>
  ),
});

/** Onboarding is the page of this layout where users may be stuck signed in without an organization. */
function OnboardingUserMenu() {
  const session = useMatch({ from: "/_auth/onboarding", shouldThrow: false, select: (match) => match.context.session });
  return session && <HeaderUserMenu session={session} />;
}

// Widths of the placeholder text lines on each card of the decorative board.
const columns = [
  { dot: "bg-muted-foreground/50", cards: [["w-3/4", "w-1/2"], ["w-5/6"], ["w-2/3", "w-2/5"]] },
  { dot: "bg-amber-500", cards: [["w-2/3", "w-5/6"], ["w-3/4", "w-1/3"]] },
  { dot: "bg-brand", cards: [["w-1/2"], ["w-4/5", "w-3/5"], ["w-2/3"]] },
];

function BrandPanel() {
  return (
    <aside className="relative hidden flex-col items-center justify-center gap-12 overflow-hidden bg-muted/40 p-12 lg:flex dark:bg-card">
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(var(--border)_1px,transparent_1px)] mask-radial-from-30% mask-radial-to-80% [background-size:20px_20px]"
      />
      <div aria-hidden className="absolute top-1/3 left-1/2 size-112 -translate-1/2 rounded-full bg-brand/10 blur-3xl" />

      <div aria-hidden className="relative grid w-full max-w-xl grid-cols-3 gap-4">
        {columns.map((column, i) => (
          <div key={i} className="grid content-start gap-3 rounded-xl border bg-background/70 p-3 shadow-sm backdrop-blur">
            <div className="flex items-center gap-2 px-1 py-1">
              <span className={cn("size-2 rounded-full", column.dot)} />
              <span className="h-2 w-12 rounded-full bg-muted-foreground/30" />
            </div>
            {column.cards.map((lines, j) => (
              <div key={j} className="grid gap-2 rounded-lg border bg-card p-3 dark:bg-muted">
                {lines.map((width) => (
                  <span key={width} className={cn("h-1.5 rounded-full bg-muted-foreground/25", width)} />
                ))}
                <span className="mt-1 size-4 justify-self-end rounded-full bg-brand/30" />
              </div>
            ))}
          </div>
        ))}
      </div>

      <p className="relative max-w-md text-center text-2xl font-medium tracking-tight text-balance">
        Tervezzetek <span className="text-brand">együtt</span>, csapatként.
      </p>
    </aside>
  );
}
