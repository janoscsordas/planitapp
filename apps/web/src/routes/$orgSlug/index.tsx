import { Link, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon, ChevronRightIcon, UserPlusIcon } from "lucide-react";
import { roleLabel } from "@planit/shared";
import { useActiveOrg } from "@/lib/org";
import { homeNav, manageNav, workspaceNav } from "@/lib/nav";
import { today } from "@/lib/dates";
import { tasksQuery, urgentTasks } from "@/lib/tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { PageHeader } from "@/components/page-header";
import { AssigneeAvatars, DueDateLabel, PriorityLabel } from "@/components/tasks/task-meta";
import { UserAvatar } from "@/components/user-avatar";

export const Route = createFileRoute("/$orgSlug/")({
  loader: ({ context: { queryClient, organizationId } }) => queryClient.query({ ...tasksQuery(organizationId), staleTime: "static" }),
  component: DashboardPage,
});

const TEAM_PREVIEW = 5;
const URGENT_PREVIEW = 5;

function greeting(hour: number) {
  if (hour >= 5 && hour < 10) return "Jó reggelt";
  if (hour >= 10 && hour < 18) return "Szép napot";
  return "Szép estét";
}

function DashboardPage() {
  const { org, session, canManage } = useActiveOrg();
  const params = Route.useParams();
  const now = new Date();
  return (
    <div className="grid gap-8">
      <PageHeader title={homeNav.label} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{now.toLocaleDateString("hu-HU", { weekday: "long", month: "long", day: "numeric" })}</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight">
            {/* Full name: Hungarian names start with the family name, so there is no reliable "first name". */}
            {greeting(now.getHours())}, {session.user.name}!
          </h2>
        </div>
        {canManage && (
          <Button asChild>
            <Link to="/$orgSlug/members" params={params}>
              <UserPlusIcon /> Tagok meghívása
            </Link>
          </Button>
        )}
      </div>

      <UrgentTasks />

      <section aria-label="Munkaterület" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {workspaceNav.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            params={params}
            className="group rounded-xl border bg-card p-5 transition-all outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <div className="flex items-start justify-between">
              <span className="grid size-11 place-items-center rounded-xl bg-brand/10 text-brand">
                <item.icon className="size-5" />
              </span>
              <ArrowUpRightIcon className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
            </div>
            <h2 className="mt-5 flex items-center gap-2 font-semibold">
              {item.label}
              {"comingSoon" in item && <Badge variant="secondary">Hamarosan</Badge>}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
          </Link>
        ))}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="gap-3 pb-3 shadow-none">
          <CardHeader>
            <CardTitle>
              <h2>Csapat</h2>
            </CardTitle>
            <CardAction className="text-sm text-muted-foreground">
              {org.members.length} tag
            </CardAction>
          </CardHeader>
          <CardContent className="px-3">
            <ItemGroup>
              {org.members.slice(0, TEAM_PREVIEW).map((m) => (
                <Item key={m.id} role="listitem" size="sm" className="flex-nowrap px-3 py-2">
                  <ItemMedia>
                    <UserAvatar name={m.user.name} image={m.user.image} size="sm" />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle>{m.user.name}</ItemTitle>
                  </ItemContent>
                  <ItemActions className="text-sm text-muted-foreground">{roleLabel(m.role)}</ItemActions>
                </Item>
              ))}
            </ItemGroup>
            {org.members.length > TEAM_PREVIEW && (
              <Button asChild variant="ghost" size="sm" className="w-full">
                <Link to="/$orgSlug/members" params={params}>Összes tag megtekintése ({org.members.length})</Link>
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className="gap-3 pb-3 shadow-none">
          <CardHeader>
            <CardTitle>
              <h2>Kezelés</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-3">
            {manageNav.map((item) => (
              <Item key={item.to} asChild size="sm" className="flex-nowrap px-3 py-2">
                <Link to={item.to} params={params}>
                  <ItemMedia className="size-8 rounded-lg [&_svg]:size-4 bg-brand/10 text-brand">
                    <item.icon />
                  </ItemMedia>
                  <ItemContent className="min-w-0 gap-0">
                    <ItemTitle>{item.label}</ItemTitle>
                    <ItemDescription className="truncate">{item.description}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <ChevronRightIcon className="size-4 text-muted-foreground" />
                  </ItemActions>
                </Link>
              </Item>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Each one opens on the tasks page. */
function UrgentTasks() {
  const { organizationId } = Route.useRouteContext();
  const params = Route.useParams();
  const { org } = useActiveOrg();
  const { data: tasks } = useSuspenseQuery(tasksQuery(organizationId));
  const urgent = urgentTasks(tasks);
  const overdue = urgent.filter((t) => t.dueDate! < today()).length;

  return (
    <Card className="gap-3 pb-3 shadow-none">
      <CardHeader>
        <CardTitle>
          <h2>Sürgős feladatok</h2>
        </CardTitle>
        {urgent.length > 0 && (
          <CardAction className="text-sm text-muted-foreground">
            {urgent.length} feladat
            {overdue > 0 && <span className="text-destructive">, ebből {overdue} lejárt</span>}
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="px-3">
        {urgent.length === 0 ? (
          <p className="px-3 pb-3 text-sm text-muted-foreground">Most nincs sürgős feladat.</p>
        ) : (
          <ul>
            {urgent.slice(0, URGENT_PREVIEW).map((task) => (
              <li key={task.id}>
                <Item asChild size="sm" className="flex-nowrap px-3 py-2">
                  <Link to="/$orgSlug/tasks" params={params} search={{ task: task.id }}>
                    <ItemContent className="min-w-0">
                      <ItemTitle className="wrap-anywhere">{task.title}</ItemTitle>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <PriorityLabel priority={task.priority} />
                        <DueDateLabel task={task} />
                      </div>
                    </ItemContent>
                    <ItemActions>
                      <AssigneeAvatars members={org.members.filter((m) => task.assigneeIds.includes(m.id))} />
                      <ChevronRightIcon className="size-4 text-muted-foreground" />
                    </ItemActions>
                  </Link>
                </Item>
              </li>
            ))}
          </ul>
        )}
        {urgent.length > URGENT_PREVIEW && (
          <Button asChild variant="ghost" size="sm" className="w-full">
            <Link to="/$orgSlug/tasks" params={params} search={{ urgent: true }}>Összes sürgős feladat megtekintése ({urgent.length})</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
