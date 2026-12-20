import { useEffect, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LEGAL_EFFECTIVE_DATE, isPlaceholder } from "@/lib/legal";
import { cn } from "@/lib/utils";

/** The links to the legal documents, for footers. */
export const legalLinks = [
  { to: "/terms", hash: undefined, label: "ÁSZF" },
  { to: "/privacy", hash: undefined, label: "Adatvédelem" },
  { to: "/terms", hash: "impresszum", label: "Impresszum" },
] as const;

/** A public document page: the privacy policy or the terms. Readable signed in or out. */
export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · PlanitApp`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Link to="/">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-20 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Hatályos: <Fill value={LEGAL_EFFECTIVE_DATE} />
        </p>
        <div className="mt-6 text-pretty text-muted-foreground">{intro}</div>
        <div className="mt-10 grid gap-10">{children}</div>
      </main>
      <footer className="border-t">
        <nav aria-label="Jogi dokumentumok" className="mx-auto flex w-full max-w-3xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted-foreground sm:px-8">
          <span>© {new Date().getFullYear()} PlanitApp</span>
          {legalLinks.map(({ to, hash, label }) => (
            <Link key={label} to={to} hash={hash} className="underline-offset-4 hover:underline">
              {label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}

/** A numbered part of a document. `id` makes it linkable (`/terms#impresszum`). */
export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-6 gap-3 leading-relaxed">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="grid list-disc gap-1.5 pl-5 marker:text-muted-foreground">{children}</ul>;
}

/** Label–value rows, e.g. the operator's details. */
export function Details({ rows, plain }: { rows: [label: string, value: ReactNode][]; plain?: boolean }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-1.5 sm:grid-cols-[11rem_1fr]", !plain && "rounded-lg border p-4")}>
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="mb-2 sm:mb-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One kind of data we keep: what, why, on what legal basis and for how long. */
export function DataRow({ title, data, purpose, basis, keptFor }: { title: string; data: ReactNode; purpose: ReactNode; basis: ReactNode; keptFor: ReactNode }) {
  return (
    <div className="grid gap-2 rounded-lg border p-4">
      <h3 className="font-semibold">{title}</h3>
      <Details
        plain
        rows={[
          ["Milyen adatok", data],
          ["Mire használjuk", purpose],
          ["Jogalap", basis],
          ["Meddig őrizzük", keptFor],
        ]}
      />
    </div>
  );
}

/** A value from lib/legal.ts. Placeholders stand out, so a page that still has one can't go unnoticed. */
export function Fill({ value, className }: { value: string; className?: string }) {
  if (!isPlaceholder(value)) return <span className={className}>{value}</span>;
  return <mark className={cn("rounded box-decoration-clone bg-amber-200/70 px-1 text-foreground dark:bg-amber-500/30", className)}>{value}</mark>;
}
