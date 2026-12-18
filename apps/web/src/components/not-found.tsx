import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { Mascot } from "@/components/mascot";

/** Also what people see who aren't members of the project in the URL, so it mustn't say whether that exists. */
export function NotFound() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <header className="px-4 py-4 sm:px-8">
        <Link to="/" className="inline-block">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-4 pt-4 pb-20 text-center">
        <div aria-hidden className="flex items-center justify-center text-[8rem] leading-none font-semibold tracking-tighter text-brand select-none sm:text-[14rem]">
          4
          <Mascot className="ml-1.5 w-26 shrink-0 sm:ml-3 sm:w-46" />4
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Planie sem találja ezt az oldalt</h1>
        <p className="mt-3 max-w-md text-pretty text-muted-foreground">
          Lehet, hogy elírás van a címben, az oldalt törölték, vagy olyan projekthez tartozik, amelynek nem vagy tagja.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {canGoBack && (
            <Button variant="outline" size="lg" onClick={() => router.history.back()}>
              <ArrowLeftIcon /> Előző oldal
            </Button>
          )}
          <Button asChild size="lg">
            <Link to="/">Irány a kezdőlap</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
