import { Link, type ErrorComponentProps } from "@tanstack/react-router";
import { RotateCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { Mascot } from "@/components/mascot";

/** Shown when a page crashes or can't load. Reloading also fixes the usual cause after a deploy: a chunk that's gone. */
export function ErrorPage({ error }: ErrorComponentProps) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <header className="px-4 py-4 sm:px-8">
        <a href="/" className="inline-block">
          <Logo />
        </a>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-4 pt-4 pb-20 text-center">
        <div aria-hidden>
          <Mascot className="w-28 sm:w-36" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Hoppá, valami elromlott</h1>
        <p className="mt-3 max-w-md text-pretty text-muted-foreground">
          Az oldalt nem sikerült betölteni. Töltsd újra, és ha a hiba nem múlik el, próbáld meg kicsit később.
        </p>
        {import.meta.env.DEV && error != null && (
          <pre className="mt-6 max-w-2xl overflow-x-auto rounded-md bg-muted p-4 text-left text-xs whitespace-pre-wrap">
            {error instanceof Error ? (error.stack ?? error.message) : String(error)}
          </pre>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button size="lg" onClick={() => window.location.reload()}>
            <RotateCwIcon /> Újratöltés
          </Button>
          <Button asChild variant="outline" size="lg">
            {/* A full page load, in case the router itself is what broke. */}
            <Link to="/" reloadDocument>
              Irány a kezdőlap
            </Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
