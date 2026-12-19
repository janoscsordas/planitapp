import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, CircleCheckIcon, ListTodoIcon, LockIcon, PencilIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { z } from "zod";
import { TASK_STATUS_LABELS, type Issue } from "@planit/shared";
import { formatDay, formatTime, timeAgo, toDay } from "@/lib/dates";
import { canManageIssue, issueQuery, markIssueRead, useIssueMutations } from "@/lib/issues";
import { messagesQuery } from "@/lib/messages";
import { notificationsQuery } from "@/lib/notifications";
import { useActiveOrg } from "@/lib/org";
import { tasksQuery } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { MessageThread } from "@/components/chat/chat-room";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IssueDialog } from "@/components/issues/issue-dialog";
import { IssueLabel, IssueStatusBadge } from "@/components/issues/issue-meta";
import { LoadingButton } from "@/components/loading-button";
import { Mascot } from "@/components/mascot";
import { PageHeader } from "@/components/page-header";
import { StatusDot } from "@/components/tasks/status-menu";
import { UserAvatar } from "@/components/user-avatar";

export const Route = createFileRoute("/$orgSlug/issues/$issueId")({
  /** `message` is the `seq` of the one to jump to. */
  validateSearch: z.object({ message: z.number().int().positive().optional().catch(undefined) }),
  loader: ({ context: { queryClient, organizationId }, params: { issueId } }) =>
    Promise.all([
      // A missing one is shown by the page.
      queryClient.ensureQueryData(issueQuery(organizationId, issueId)).catch(() => {}),
      queryClient.prefetchInfiniteQuery(messagesQuery(organizationId, issueId)),
      queryClient.ensureQueryData(tasksQuery(organizationId)), // for mentioning them, and the linked one
    ]),
  component: IssuePage,
});

function IssuePage() {
  const { issueId } = Route.useParams();
  const { org } = useActiveOrg();
  const { data: issue, isError } = useQuery(issueQuery(org.id, issueId));

  if (!issue) {
    return isError ? <Gone /> : <DetailSkeleton />;
  }
  return <IssueView issue={issue} />;
}

function IssueView({ issue }: { issue: Issue }) {
  const { org, session, canManage } = useActiveOrg();
  const { message } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { edit, setStatus, remove } = useIssueMutations(org.id);
  const [editing, setEditing] = useState(false);
  const allowed = canManageIssue(issue, session.user.id, canManage);
  const closed = issue.status === "closed";

  useMarkRead(issue.id);
  // Forgotten once it's shown, so the same link works again.
  const onShown = useCallback(() => void navigate({ search: {}, replace: true, resetScroll: false }), [navigate]);

  const toggleStatus = (
    <LoadingButton
      variant={closed ? "outline" : "default"}
      size="sm"
      loading={setStatus.isPending}
      onClick={() => setStatus.mutate({ id: issue.id, status: closed ? "open" : "closed" })}
    >
      {closed ? <RotateCcwIcon /> : <CircleCheckIcon />}
      {closed ? "Újranyitás" : "Lezárás"}
    </LoadingButton>
  );

  return (
    <div data-fill className="flex h-full min-h-0 flex-col">
      <PageHeader title={`#${issue.number} ${issue.title}`} detail="Hibajegyek">
        <Button asChild variant="ghost" size="icon-sm" className="shrink-0">
          <Link to="/$orgSlug/issues" params={{ orgSlug: org.slug }} aria-label="Vissza a hibajegyekhez">
            <ArrowLeftIcon />
          </Link>
        </Button>
      </PageHeader>

      <header className="shrink-0 border-b px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="min-w-0 text-xl leading-snug font-semibold text-balance wrap-anywhere">
              {issue.title} <span className="font-normal text-muted-foreground tabular-nums">#{issue.number}</span>
            </h2>
            {allowed && (
              <div className="flex shrink-0 items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  <PencilIcon /> <span className="max-sm:sr-only">Szerkesztés</span>
                </Button>
                {toggleStatus}
                <ConfirmDialog
                  title={`Törlöd a #${issue.number} hibajegyet?`}
                  description="A hibajegy és a teljes beszélgetés mindenkinél eltűnik, és nem állítható vissza."
                  confirmLabel="Törlés"
                  onConfirm={() =>
                    remove.mutate(issue.id, { onSuccess: () => void navigate({ to: "/$orgSlug/issues", params: { orgSlug: org.slug } }) })
                  }
                  trigger={
                    <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label="Hibajegy törlése">
                      <Trash2Icon />
                    </Button>
                  }
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted-foreground">
            <IssueStatusBadge status={issue.status} />
            <span>
              <span className="font-medium text-foreground">{issue.author?.name ?? "Törölt felhasználó"}</span> nyitotta{" "}
              <time dateTime={issue.createdAt} title={new Date(issue.createdAt).toLocaleString("hu-HU")}>
                {timeAgo(issue.createdAt)}
              </time>
            </span>
            <span aria-hidden>·</span>
            <span>{issue.commentCount} hozzászólás</span>
            {issue.labels.length > 0 && (
              <span className="flex flex-wrap gap-1">
                {issue.labels.map((l) => (
                  <IssueLabel key={l} label={l} />
                ))}
              </span>
            )}
          </div>
          {/* Small screens have no room for the side panel. */}
          <details className="group rounded-lg border bg-card lg:hidden" open={issue.commentCount === 0}>
            <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium select-none marker:hidden">
              Részletek <span className="text-muted-foreground group-open:hidden">megjelenítése</span>
            </summary>
            <div className="max-h-[40svh] overflow-y-auto border-t px-3 py-3">
              <IssueDetails issue={issue} />
            </div>
          </details>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Hozzászólások" className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={<Spinner className="m-auto" />}>
            <MessageThread
              room={issue.id}
              showSeq={message}
              onShown={onShown}
              empty={
                <>
                  <EmptyTitle>
                    <h3>Még nincs hozzászólás</h3>
                  </EmptyTitle>
                  <EmptyDescription>
                    {closed ? "A hibajegyet hozzászólás nélkül zárták le." : "Kezdjétek el a megbeszélést! A @ jellel embereket, a # jellel feladatokat említhetsz meg."}
                  </EmptyDescription>
                </>
              }
              footer={
                closed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-muted/50 px-4 py-3 text-sm">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <LockIcon className="size-4 shrink-0" />
                      <span>
                        {issue.closedBy?.name ?? "Valaki"} lezárta ezt a hibajegyet
                        {issue.closedAt && ` ${timeAgo(issue.closedAt)}`}, ezért nem lehet hozzászólni.
                      </span>
                    </span>
                    {allowed && toggleStatus}
                  </div>
                ) : undefined
              }
            />
          </Suspense>
        </section>
        <aside aria-label="Részletek" className="hidden w-80 shrink-0 overflow-y-auto border-l bg-muted/20 p-5 lg:block xl:w-96">
          <IssueDetails issue={issue} />
        </aside>
      </div>

      {editing && (
        <IssueDialog
          issue={issue}
          onClose={() => setEditing(false)}
          onCreate={async () => {}}
          onEdit={(changes) => edit.mutateAsync({ id: issue.id, changes })}
        />
      )}
    </div>
  );
}

function IssueDetails({ issue }: { issue: Issue }) {
  const { org } = useActiveOrg();
  // As it is now: it may have been renamed or finished since.
  const { data: task } = useQuery({ ...tasksQuery(org.id), select: (tasks) => tasks.find((t) => t.id === issue.task?.id) });
  return (
    <dl className="grid gap-5 text-sm">
      <Detail term="Leírás">
        {issue.description ? (
          <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">
            <Linkified text={issue.description} />
          </p>
        ) : (
          <p className="text-muted-foreground italic">Nincs leírás.</p>
        )}
      </Detail>
      <Detail term="Kapcsolódó feladat">
        {issue.task ? (
          <Link
            to="/$orgSlug/tasks"
            params={{ orgSlug: org.slug }}
            search={{ task: issue.task.id }}
            className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            {task ? <StatusDot status={task.status} /> : <ListTodoIcon className="size-4 text-muted-foreground" />}
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate font-medium", task?.status === "done" && "line-through")}>{task?.title ?? issue.task.title}</span>
              {task && <span className="text-xs text-muted-foreground">{TASK_STATUS_LABELS[task.status]}</span>}
            </span>
          </Link>
        ) : (
          <p className="text-muted-foreground">Nincs</p>
        )}
      </Detail>
      <Detail term="Címkék">
        {issue.labels.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {issue.labels.map((l) => (
              <Link key={l} to="/$orgSlug/issues" params={{ orgSlug: org.slug }} search={{ label: l, status: "all" }} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <IssueLabel label={l} className="hover:bg-(--label)/22" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">Nincs</p>
        )}
      </Detail>
      <Detail term="Létrehozta">
        <Person person={issue.author} at={issue.createdAt} />
      </Detail>
      {issue.status === "closed" && issue.closedAt && (
        <Detail term="Lezárta">
          <Person person={issue.closedBy} at={issue.closedAt} />
        </Detail>
      )}
    </dl>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Person({ person, at }: { person: Issue["author"]; at: string }) {
  const { org } = useActiveOrg();
  const current = org.members.find((m) => m.userId === person?.id)?.user ?? person;
  const name = current?.name ?? "Törölt felhasználó";
  return (
    <div className="flex items-center gap-2">
      <UserAvatar name={name} image={current?.image} size="sm" />
      <div className="min-w-0 leading-tight">
        <p className="truncate font-medium">{name}</p>
        <time dateTime={at} className="text-xs text-muted-foreground">
          {formatDay(toDay(new Date(at)))} {formatTime(at)}
        </time>
      </div>
    </div>
  );
}

const URL_PATTERN = /(https?:\/\/[^\s<>"]*[^\s<>".,:;!?)\]'])/;

/** Links in plain text become clickable. Nothing else is interpreted. */
function Linkified({ text }: { text: string }) {
  return text.split(URL_PATTERN).map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="text-brand underline underline-offset-2">
        {part}
      </a>
    ),
  );
}

/** Its mentions of them are seen while the page is in view. */
function useMarkRead(issueId: string) {
  const { org } = useActiveOrg();
  const queryClient = useQueryClient();
  const { data: unseen } = useQuery({
    ...notificationsQuery(org.id),
    select: ({ notifications }) => notifications.some((n) => !n.readAt && n.message?.issue?.id === issueId),
  });
  useEffect(() => {
    if (!unseen) return;
    const mark = () => document.visibilityState === "visible" && void markIssueRead(queryClient, org.id, issueId);
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [unseen, issueId, org.id]);
}

function Gone() {
  const { org } = useActiveOrg();
  return (
    <div className="grid gap-6">
      <PageHeader title="Hibajegyek" />
      <Empty className="border bg-card">
        <EmptyHeader>
          <Mascot className="mb-2 w-32" />
          <EmptyTitle>
            <h2>Ez a hibajegy nem található</h2>
          </EmptyTitle>
          <EmptyDescription>Lehet, hogy törölték, vagy hibás a link.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline" size="sm">
            <Link to="/$orgSlug/issues" params={{ orgSlug: org.slug }}>
              Vissza a hibajegyekhez
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
