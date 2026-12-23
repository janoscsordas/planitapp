import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "planit-cookie-notice";

function wasDismissed() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dismissed";
  } catch {
    return false;
  }
}

/**
 * Tells visitors about cookies, on the landing and auth pages. It only informs, and doesn't ask for consent: the app has
 * nothing but necessary cookies and the visitor's own settings (listed in routes/privacy.tsx, section 4). Analytics or
 * marketing cookies would need a real choice here, and must not be set before the visitor accepts them.
 *
 * Goes last on the page: being sticky, it stays in view but takes up its own space, so it never hides the end of a form.
 */
export function CookieNotice() {
  const [dismissed, setDismissed] = useState(wasDismissed);
  if (dismissed) return null;

  function dismiss() {
    try {
      localStorage.setItem(STORAGE_KEY, "dismissed");
    } catch {
      // Storage blocked: the notice just comes back after a reload.
    }
    setDismissed(true);
  }

  return (
    <section aria-label="Tájékoztatás a sütikről" className="sticky bottom-0 z-40 border-t bg-background">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <p className="text-sm text-pretty text-muted-foreground">
          Csak a működéshez és a beállítások megjegyzéséhez használunk sütiket, követésre és hirdetésre nem.{" "}
          {/* In a new tab, so what's typed into a form stays. */}
          <Link to="/privacy" hash="sutik" target="_blank" className="text-foreground underline underline-offset-4">
            Részletek
          </Link>
        </p>
        <Button size="sm" onClick={dismiss}>
          Rendben
        </Button>
      </div>
    </section>
  );
}
