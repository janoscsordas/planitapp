import { Suspense, lazy, type ReactNode } from "react";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { FREE_ORGANIZATION_LIMIT } from "@planit/shared";
import { sessionQuery } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DeadlinesDemo, InviteDemo, RolesDemo } from "@/components/landing/feature-demos";
import { GreenShapes } from "@/components/landing/green-shapes";
import { SyncedScreens } from "@/components/landing/synced-screens";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

/** Public landing page. Signed-in users go straight to their projects. */
export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    // The page itself doesn't need the API, so show it even when the session can't be checked.
    const session = await context.queryClient.query({ ...sessionQuery, staleTime: "static" }).catch(() => null);
    if (session) throw redirect({ to: "/projects" });
  },
  component: LandingPage,
});

// Brings drag and drop and the calendar with it, so the text doesn't wait for it.
const DemoBoard = lazy(() => import("@/components/landing/demo-board"));

const sections = [
  { href: "#funkciok", label: "Funkciók" },
  { href: "#arak", label: "Árak" },
  { href: "#kerdesek", label: "Kérdések" },
];

const steps = [
  { title: "Hozz létre egy projektet", text: "Adj neki nevet, és már nyílik is az üres tábla. A projekt saját címet kap, amelyet te választasz." },
  { title: "Hívd meg a csapatot", text: "Küldj meghívólinket a közös csoportba, vagy hívj meg valakit e-mailben. A linkkel regisztráció után rögtön csatlakozhatnak." },
  { title: "Osszátok szét a munkát", text: "Vegyétek fel a feladatokat, jelöljétek ki a felelősöket, és húzzátok át a kártyát, ahogy halad a munka." },
];

const freePlan = [
  `${FREE_ORGANIZATION_LIMIT} saját projekt`,
  "Csatlakozás mások projektjeihez, a kereten felül",
  "Tábla- és listanézet",
  "Azonnal megjelenő változások",
  "Meghívólinkek és e-mailes meghívók",
  "Szerepkörök: tulajdonos, adminisztrátor, tag",
];

const questions = [
  { q: "Tényleg ingyenes?", a: `Igen, ${FREE_ORGANIZATION_LIMIT} saját projektig. Bankkártyát sem kérünk a regisztrációhoz.` },
  { q: "Mi számít saját projektnek?", a: "Az, amelynek te vagy a tulajdonosa. Ha más projektjében vagy adminisztrátor vagy tag, az nem fogyasztja a keretedet." },
  { q: "A csapattagjaimnak is regisztrálniuk kell?", a: "Igen, mindenki a saját fiókjával dolgozik. Így látszik, melyik feladatnak ki a felelőse." },
  { q: "Kell hozzá telepíteni valamit?", a: "Nem. A PlanitApp böngészőben fut, számítógépen és telefonon is." },
  { q: "Mi lesz a feladatokkal, ha valaki kilép?", a: "A feladatok a projektben maradnak. Csak az illető kerül le róluk felelősként, így újra kioszthatjátok őket." },
  { q: "Törölhetem a fiókomat?", a: "Bármikor, a fiókbeállításokban. Előbb töröld vagy add át a saját projektjeidet, hogy egyik se maradjon tulajdonos nélkül." },
];

const container = "mx-auto w-full max-w-7xl px-4 sm:px-8";
const heading = "text-3xl font-semibold tracking-tight text-balance sm:text-4xl";

function LandingPage() {
  return (
    <div data-smooth-scroll className="min-h-dvh overflow-x-clip">
      <div className="relative isolate">
        <header className={cn(container, "flex items-center justify-between gap-4 py-4 lg:grid lg:grid-cols-[1fr_auto_1fr]")}>
          <Link to="/" className="justify-self-start">
            <Logo />
          </Link>
          <nav aria-label="Az oldal részei" className="flex gap-7 text-sm font-medium max-lg:hidden">
            {sections.map(({ href, label }) => (
              <a key={href} href={href} className="underline-offset-4 hover:underline">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center justify-end gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost">
              <Link to="/login">Bejelentkezés</Link>
            </Button>
            <Button asChild className="max-sm:hidden">
              <Link to="/signup">Regisztráció</Link>
            </Button>
          </div>
        </header>

        {/* The bottom padding is what the demo below is pulled up over, and where the shapes show on small screens. */}
        <div className={cn(container, "relative pt-14 pb-96 sm:pt-20 lg:pt-24 lg:pb-72")}>
          <GreenShapes className="right-[-12%] bottom-12 w-80 sm:right-0 sm:bottom-20 sm:w-96 lg:top-10 lg:right-0 lg:bottom-auto lg:w-[min(44%,36rem)]" />
          <h1 className="max-w-xl text-5xl leading-none font-semibold tracking-tight text-balance sm:text-7xl xl:max-w-2xl xl:text-8xl">
            Lássátok, ki min dolgozik.
          </h1>
          <p className="mt-6 max-w-md text-lg text-pretty text-muted-foreground">
            A PlanitApp közös feladattábla kis és közepes csapatoknak. Amit az egyikőtök módosít, azt a többiek azonnal látják.
          </p>
          <Button asChild size="lg" className="mt-8 h-12 text-base">
            <Link to="/signup">Ingyenes regisztráció</Link>
          </Button>
        </div>
      </div>

      <main>
        <section aria-label="Kipróbálható minta" className={cn(container, "relative -mt-56")}>
          <div className="h-144 overflow-hidden rounded-2xl border bg-background shadow-xl lg:h-113">
            <Suspense>
              <DemoBoard />
            </Suspense>
          </div>
          <p className="mt-4 text-center text-sm text-pretty text-muted-foreground">
            Ez a valódi felület: helyezz át, nyiss meg vagy vegyél fel egy kártyát. Csak minta, semmit sem mentünk el.
          </p>
        </section>

        <section className={cn(container, "grid items-center gap-10 py-24 sm:py-32 lg:grid-cols-[2fr_3fr] lg:gap-16")}>
          <div>
            <h2 className={heading}>Nem kell frissíteni, és megkérdezni sem.</h2>
            <p className="mt-4 max-w-lg text-lg text-pretty text-muted-foreground">
              A változások maguktól megjelennek mindenkinél, akinél nyitva van a projekt. Állítsd át az egyik feladatot, és figyeld a másik képernyőt.
            </p>
          </div>
          <SyncedScreens />
        </section>

        <section id="funkciok" className="scroll-mt-8 border-y bg-muted/50 dark:bg-card">
          <div className={cn(container, "py-24 sm:py-28")}>
            <h2 className={heading}>Ami a közös munkához kell</h2>
            <div className="mt-12 grid gap-x-12 gap-y-16 lg:grid-cols-5">
              <Feature className="lg:col-span-3" title="Egy link, és bent vannak" text="Te döntöd el, meddig él a meghívólink, hányan használhatják, és milyen szerepkört ad. Ha rossz helyre került, visszavonod.">
                <InviteDemo />
              </Feature>
              <Feature className="lg:col-span-2" title="Mindenki annyit kezel, amennyit kell" text="A tulajdonos és az adminisztrátorok kezelik a tagokat, a többiek a feladatokkal foglalkoznak.">
                <RolesDemo />
              </Feature>
              <Feature className="lg:col-span-2" title="Semmi sem csúszik el észrevétlenül" text="A mai határidő kiemelve, a lejárt pirossal látszik. Egy feladatnak több felelőse is lehet.">
                <DeadlinesDemo />
              </Feature>
              <div className="lg:col-span-3">
                <h3 className="text-xl font-semibold tracking-tight">És ami még benne van</h3>
                <dl className="mt-6 divide-y border-y">
                  <Extra title="Keresés és szűrés">Szűrj felelősre és prioritásra, vagy keress rá a feladat szövegére.</Extra>
                  <Extra title="Külön projektek">Mindegyiknek saját tagjai és feladatai vannak, és egy menüből válthatsz köztük.</Extra>
                  <Extra title="Telefonon is">Kis képernyőn egyszerre egy oszlopot látsz, és egy menüből állíthatod át az állapotot.</Extra>
                  <Extra title="Világos és sötét téma">Válassz egyet, vagy kövesse a rendszered beállítását.</Extra>
                  <Extra title="Hibajegyek és chat" soon>
                    Ezeken most dolgozunk, a projekteken belül lesznek elérhetők.
                  </Extra>
                </dl>
              </div>
            </div>
          </div>
        </section>

        <section className={cn(container, "py-24 sm:py-32")}>
          <h2 className={heading}>Három lépés az első közös tábláig</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {steps.map(({ title, text }, i) => (
              <li key={title} className="border-t-2 border-brand pt-5">
                <span aria-hidden className="text-4xl font-semibold text-brand tabular-nums">
                  {i + 1}
                </span>
                <h3 className="mt-3 text-xl font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-pretty text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="arak" className="scroll-mt-8 border-t">
          <div className={cn(container, "py-24 sm:py-32")}>
            <h2 className={heading}>Árak</h2>
            <p className="mt-4 max-w-xl text-lg text-pretty text-muted-foreground">Most egyetlen csomag van, és az ingyenes.</p>
            <div className="mt-12 grid gap-6 lg:grid-cols-[2fr_1fr]">
              <div className="grid gap-8 rounded-2xl border-2 border-brand bg-card p-6 sm:grid-cols-2 sm:p-8">
                <div className="flex flex-col items-start">
                  <h3 className="text-xl font-semibold">Ingyenes</h3>
                  <p className="mt-4 text-6xl font-semibold tracking-tight">0 Ft</p>
                  <p className="mt-3 text-pretty text-muted-foreground">Időkorlát és bankkártya nélkül.</p>
                  <Button asChild size="lg" className="mt-8 text-base sm:mt-auto">
                    <Link to="/signup">Ingyenes regisztráció</Link>
                  </Button>
                </div>
                <ul className="grid content-start gap-3">
                  {freePlan.map((item) => (
                    <li key={item} className="flex gap-3">
                      <CheckIcon className="mt-1 size-4 shrink-0 text-brand" aria-hidden /> {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-dashed p-6 sm:p-8">
                <h3 className="text-xl font-semibold">Nagyobb csomag</h3>
                <p className="mt-4 text-2xl font-semibold tracking-tight text-muted-foreground">Még készül</p>
                <p className="mt-3 text-pretty text-muted-foreground">
                  Azoknak, akiknek {FREE_ORGANIZATION_LIMIT} saját projektnél többre van szükségük. Az ára és a tartalma még nem végleges.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="kerdesek" className="scroll-mt-8 border-t">
          <div className={cn(container, "grid gap-10 py-24 sm:py-32 lg:grid-cols-[2fr_3fr] lg:gap-16")}>
            <h2 className={heading}>Gyakori kérdések</h2>
            <div className="divide-y border-y">
              {questions.map(({ q, a }, i) => (
                <details key={q} open={i === 0} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-5 text-lg font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronDownIcon className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                  </summary>
                  <p className="max-w-prose pb-6 text-pretty text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <div className="border-t">
        <section className="relative isolate overflow-hidden">
          <div className={cn(container, "relative py-24 max-sm:pb-72 sm:py-36")}>
            <GreenShapes className="right-[-12%] bottom-[-6rem] w-80 sm:top-1/2 sm:right-0 sm:bottom-auto sm:w-96 sm:-translate-y-1/2 max-lg:sm:translate-x-1/3 lg:w-112" />
            <h2 className="max-w-2xl text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:max-w-md sm:text-6xl lg:max-w-2xl">
              Kezdjétek a következő feladattal.
            </h2>
            <Button asChild size="lg" className="mt-8 h-12 text-base">
              <Link to="/signup">Ingyenes regisztráció</Link>
            </Button>
          </div>
        </section>
        <footer className={cn(container, "flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t py-6 text-sm text-muted-foreground")}>
          <span>© {new Date().getFullYear()} PlanitApp</span>
          <nav aria-label="Lábléc" className="flex flex-wrap gap-x-6 gap-y-2">
            {sections.map(({ href, label }) => (
              <a key={href} href={href} className="underline-offset-4 hover:underline">
                {label}
              </a>
            ))}
            <Link to="/login" className="underline-offset-4 hover:underline">
              Bejelentkezés
            </Link>
          </nav>
        </footer>
      </div>
    </div>
  );
}

/** A feature shown with a piece of the app. */
function Feature({ title, text, className, children }: { title: string; text: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 mb-6 max-w-prose text-pretty text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

function Extra({ title, soon, children }: { title: string; soon?: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[12rem_1fr]">
      <dt className="font-medium">
        {title} {soon && <span className="block text-sm font-normal text-brand">Még készül</span>}
      </dt>
      <dd className="text-pretty text-muted-foreground">{children}</dd>
    </div>
  );
}
