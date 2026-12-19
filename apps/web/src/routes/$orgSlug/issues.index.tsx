import { useEffect, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeftIcon, ChevronRightIcon, CircleCheckIcon, CircleDotIcon, ListTodoIcon, MessageSquareIcon, PlusIcon, SearchIcon, TagIcon } from "lucide-react";
import { z } from "zod";
import { ISSUE_STATUSES, type Issue } from "@planit/shared";
import { timeAgo } from "@/lib/dates";
import { issueLabelsQuery, issuesQuery, useIssueMutations } from "@/lib/issues";
import { useActiveOrg } from "@/lib/org";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { IssueDialog } from "@/components/issues/issue-dialog";
import { IssueLabel, IssueStatusIcon } from "@/components/issues/issue-meta";
import { Mascot } from "@/components/mascot";
import { PageHeader } from "@/components/page-header";
import { UserAvatar } from "@/components/user-avatar";

const searchSchema = z.object({
  page: z.number().int().positive().optional().catch(undefined),
  status: z.enum([...ISSUE_STATUSES, "all"]).optional().catch(undefined),
  label: z.string().max(30).optional().catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
  /** Opens the dialog for a new one. */
  create: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute("/$orgSlug/issues/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search: { page, status, label, q } }) => ({ page, status, label, q }),
  loader: ({ context: { queryClient, organizationId }, deps }) => queryClient.ensureQueryData(issuesQuery(organizationId, deps)),
  component: IssuesPage,
});

const SEARCH_DELAY_MS = 300;

function IssuesPage() {
  const { org } = useActiveOrg();
  const search = Route.useSearch();
  const { page = 1, status = "open", label, q, create: creating = false } = search;
  const navigate = Route.useNavigate();
  const { data, isFetching, isPlaceholderData } = useQuery(issuesQuery(org.id, { page, status, label, q }));
  const { data: labels = [] } = useQuery(issueLabelsQuery(org.id));
  const { create } = useIssueMutations(org.id);
  const created = useRef<string | null>(null);

  const setSearch = (changes: Partial<z.infer<typeof searchSchema>>, replace = false) =>
    navigate({ search: (prev) => ({ ...prev, page: undefined, ...changes }), replace, resetScroll: false });

  // The URL follows the search box once the typing stops.
  const [text, setText] = useState(q ?? "");
  useEffect(() => setText(q ?? ""), [q]);
  useEffect(() => {
    if (text.trim() === (q ?? "")) return;
    const timer = setTimeout(() => void setSearch({ q: text.trim() || undefined }, true), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const issues = data?.issues ?? [];
  const counts = data?.counts ?? { open: 0, closed: 0 };
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (data?.pageSize ?? 25)));
  const isFiltering = !!label || !!q;
  const nothingYet = !isFiltering && counts.open + counts.closed === 0;

  // Past the end, e.g. after the last one on the last page was closed.
  useEffect(() => {
    if (data && !isPlaceholderData && page > pageCount) void setSearch({ page: pageCount > 1 ? pageCount : undefined }, true);
  }, [data, page, pageCount]);

  const openCreate = (open: boolean) => {
    created.current = null;
    return navigate({ search: (prev) => ({ ...prev, create: open || undefined }), resetScroll: false });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title="Hibajegyek"
        detail={`${counts.open} nyitott`}
        actions={
          <Button size="sm" className="max-sm:size-8" onClick={() => openCreate(true)}>
            <PlusIcon />
            <span className="max-sm:sr-only">Új hibajegy</span>
          </Button>
        }
      />

      {nothingYet && !isFetching ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <Mascot mood="happy" className="mb-2 w-32" />
            <EmptyTitle>
              <h2>Még nincs hibajegy</h2>
            </EmptyTitle>
            <EmptyDescription>
              Ha valami nem működik egy feladatnál, nyiss egy hibajegyet: leírhatod a problémát, címkézheted, és a csapat a saját szálában
              megbeszélheti.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => openCreate(true)}>
              <PlusIcon /> Első hibajegy létrehozása
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <InputGroup className="max-sm:col-span-2 sm:w-72">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label="Keresés a hibajegyek között"
                placeholder="Keresés címre vagy #számra…"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </InputGroup>
            <Select value={label ?? "all"} onValueChange={(v) => void setSearch({ label: v === "all" ? undefined : v })}>
              <SelectTrigger className="w-full min-w-0 sm:w-auto" aria-label="Szűrés címke szerint">
                <TagIcon className="text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value="all">Minden címke</SelectItem>
                {/* The one in the URL may not be in use anymore. */}
                {[...new Set([...(label ? [label] : []), ...labels])].map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isFiltering && (
              <Button
                variant="ghost"
                onClick={() => {
                  setText("");
                  void setSearch({ label: undefined, q: undefined });
                }}
              >
                Szűrők törlése
              </Button>
            )}
          </div>

          <section aria-label="Hibajegyek" className="overflow-hidden rounded-xl border bg-card">
            <div role="tablist" aria-label="Állapot" className="flex items-center gap-1 border-b bg-muted/40 px-2 py-1.5">
              <StatusTab active={status === "open"} onClick={() => void setSearch({ status: undefined })} icon={CircleDotIcon} label="Nyitott" count={counts.open} />
              <StatusTab active={status === "closed"} onClick={() => void setSearch({ status: "closed" })} icon={CircleCheckIcon} label="Lezárt" count={counts.closed} />
              <StatusTab active={status === "all"} onClick={() => void setSearch({ status: "all" })} label="Összes" count={counts.open + counts.closed} />
            </div>

            {!data ? (
              <ListSkeleton />
            ) : issues.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-muted-foreground">
                <p className="font-medium text-foreground">{isFiltering ? "Nincs találat" : status === "closed" ? "Még nincs lezárt hibajegy" : "Nincs nyitott hibajegy"}</p>
                <p className="mt-1">{isFiltering ? "Próbálj más keresést vagy címkét." : status === "open" ? "Minden probléma megoldva. 🎉" : null}</p>
              </div>
            ) : (
              <ul className={cn("divide-y transition-opacity", isPlaceholderData && "opacity-60")} aria-busy={isPlaceholderData}>
                {issues.map((issue) => (
                  <IssueRow key={issue.id} issue={issue} onLabel={(l) => void setSearch({ label: l })} />
                ))}
              </ul>
            )}
          </section>

          {total > 0 && (
            <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} total={total} pageSize={data?.pageSize ?? 25} />
          )}
        </>
      )}

      {creating && (
        <IssueDialog
          issue={null}
          // Once the dialog is gone: closing it would otherwise take the URL back here.
          onClose={() =>
            created.current
              ? navigate({ to: "/$orgSlug/issues/$issueId", params: { orgSlug: org.slug, issueId: created.current } })
              : openCreate(false)
          }
          onCreate={async (values) => {
            created.current = (await create.mutateAsync(values)).id;
          }}
          onEdit={async () => {}}
        />
      )}
    </div>
  );
}

interface StatusTabProps {
  active: boolean;
  onClick: () => void;
  icon?: typeof CircleDotIcon;
  label: string;
  count: number;
}

function StatusTab({ active, onClick, icon: Icon, label, count }: StatusTabProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        active && "bg-background font-medium text-foreground shadow-xs",
      )}
    >
      {Icon && <Icon className="size-4" />}
      {label}
      <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{count}</span>
    </button>
  );
}

function IssueRow({ issue, onLabel }: { issue: Issue; onLabel: (label: string) => void }) {
  const { org } = useActiveOrg();
  const author = org.members.find((m) => m.userId === issue.author?.id)?.user ?? issue.author;
  const name = author?.name ?? "Törölt felhasználó";
  return (
    <li className="group relative flex items-start gap-3 px-4 py-3 hover:bg-muted/40">
      <IssueStatusIcon status={issue.status} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            to="/$orgSlug/issues/$issueId"
            params={{ orgSlug: org.slug, issueId: issue.id }}
            className="font-medium outline-none after:absolute after:inset-0 hover:text-brand focus-visible:underline"
          >
            {issue.title}
          </Link>
          {issue.labels.map((l) => (
            // Above the row's link, so they filter instead.
            <IssueLabel key={l} label={l} onClick={() => onLabel(l)} className="relative z-10" title={`Szűrés erre: ${l}`} />
          ))}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span className="tabular-nums">#{issue.number}</span>
          <span aria-hidden>·</span>
          {issue.status === "closed" && issue.closedAt ? (
            <span>
              {issue.closedBy?.name ?? "Valaki"} lezárta {timeAgo(issue.closedAt)}
            </span>
          ) : (
            <span>
              {name} nyitotta {timeAgo(issue.createdAt)}
            </span>
          )}
          {issue.task && (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex min-w-0 items-center gap-1">
                <ListTodoIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="sr-only">Feladat:</span>
                <span className="max-w-64 truncate">{issue.task.title}</span>
              </span>
            </>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
        {issue.commentCount > 0 && (
          <span className="inline-flex items-center gap-1 tabular-nums" title={`${issue.commentCount} hozzászólás`}>
            <MessageSquareIcon className="size-3.5" aria-hidden />
            {issue.commentCount}
            <span className="sr-only">hozzászólás</span>
          </span>
        )}
        <UserAvatar name={name} image={author?.image} size="sm" className="max-sm:hidden" />
      </div>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div className="divide-y">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-start gap-3 px-4 py-3.5">
          <Skeleton className="size-4 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** 1 … 4 5 [6] 7 8 … 20 */
function pageNumbers(page: number, count: number): (number | "gap")[] {
  const shown = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...shown].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1]! > 1 ? (p - sorted[i - 1]! === 2 ? [p - 1, p] : ["gap" as const, p]) : [p]));
}

function Pagination({ page, pageCount, total, pageSize }: { page: number; pageCount: number; total: number; pageSize: number }) {
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const link = (p: number) => ({ to: "." as const, search: (prev: Record<string, unknown>) => ({ ...prev, page: p > 1 ? p : undefined }) });
  return (
    <nav aria-label="Oldalak" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground tabular-nums">
        {from}–{to} / {total}
      </p>
      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="sm" aria-disabled={page === 1} className={cn(page === 1 && "pointer-events-none opacity-50")}>
            <Link {...link(page - 1)} aria-label="Előző oldal">
              <ChevronLeftIcon />
              <span className="max-sm:hidden">Előző</span>
            </Link>
          </Button>
          {pageNumbers(page, pageCount).map((p, i) =>
            p === "gap" ? (
              <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>
                …
              </span>
            ) : (
              <Button key={p} asChild variant={p === page ? "default" : "ghost"} size="sm" className="min-w-8 tabular-nums max-sm:hidden">
                <Link {...link(p)} aria-current={p === page ? "page" : undefined} aria-label={`${p}. oldal`}>
                  {p}
                </Link>
              </Button>
            ),
          )}
          <span className="px-2 text-sm text-muted-foreground tabular-nums sm:hidden">
            {page} / {pageCount}
          </span>
          <Button asChild variant="outline" size="sm" aria-disabled={page === pageCount} className={cn(page === pageCount && "pointer-events-none opacity-50")}>
            <Link {...link(page + 1)} aria-label="Következő oldal">
              <span className="max-sm:hidden">Következő</span>
              <ChevronRightIcon />
            </Link>
          </Button>
        </div>
      )}
    </nav>
  );
}
