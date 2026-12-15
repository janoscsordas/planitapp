import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ChevronRightIcon, LinkIcon, PlusIcon } from "lucide-react";
import { FREE_ORGANIZATION_LIMIT, roleLabel } from "@planit/shared";
import { membershipsQuery, requireSession, userInvitationsQuery } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { CreateOrgForm } from "@/components/projects/create-org-form";
import { InvitationList, InviteLinkForm } from "@/components/projects/join-team";
import { Logo } from "@/components/logo";
import { StatusAlert } from "@/components/status-alert";
import { ThemeToggle } from "@/components/theme-toggle";
import { HeaderUserMenu } from "@/components/account/user-menu";

/** Every organization the user owns or belongs to. */
export const Route = createFileRoute("/projects")({
  /** `create` opens the dialog for a new organization. */
  validateSearch: z.object({ create: z.boolean().optional() }),
  beforeLoad: async ({ context, location }) => ({ session: await requireSession(context.queryClient, location.href) }),
  loader: async ({ context }) => {
    const orgs = await context.queryClient.query({ ...membershipsQuery, staleTime: "static" });
    // Keeps ?settings, so the account settings dialog still opens there.
    if (orgs.length === 0) throw redirect({ to: "/onboarding", search: ({ settings }) => ({ settings }), replace: true });
  },
  component: OrganizationsPage,
});

function OrganizationsPage() {
  const { create = false } = Route.useSearch();
  const { session } = Route.useRouteContext();
  const { data: orgs } = useSuspenseQuery(membershipsQuery);
  const { data: invitations = [] } = useQuery(userInvitationsQuery);
  const navigate = Route.useNavigate();

  const owned = orgs.filter((o) => o.role === "owner");
  const joined = orgs.filter((o) => o.role !== "owner");

  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between border-b px-4 py-3 sm:px-6">
        <Link to="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <HeaderUserMenu session={session} />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-4xl gap-8 px-4 py-10 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Projektjeim</h1>
          <div className="flex flex-wrap gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <LinkIcon /> Csatlakozás linkkel
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Csatlakozás linkkel</DialogTitle>
                  <DialogDescription>Illeszd be a meghívólinket, amelyet a csapatodtól kaptál.</DialogDescription>
                </DialogHeader>
                <InviteLinkForm />
              </DialogContent>
            </Dialog>
            <Dialog open={create} onOpenChange={(open) => void navigate({ search: open ? { create: true } : {}, replace: true, resetScroll: false })}>
              <DialogTrigger asChild>
                <Button>
                  <PlusIcon /> Új projekt
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Projekt létrehozása</DialogTitle>
                  <DialogDescription>A csapatod közös helye a feladatoknak, hibajegyeknek és a chatnek.</DialogDescription>
                </DialogHeader>
                {owned.length >= FREE_ORGANIZATION_LIMIT ? (
                  <StatusAlert tone="info">
                    Az ingyenes csomagban legfeljebb {FREE_ORGANIZATION_LIMIT} saját projekted lehet, és ezt már elérted. Új létrehozásához előbb
                    törölj vagy adj át egyet.
                  </StatusAlert>
                ) : (
                  <CreateOrgForm />
                )}
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {invitations.length > 0 && (
          <section className="grid gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">Meghívóid</h2>
            <InvitationList invitations={invitations} />
          </section>
        )}

        <OrgSection title={`Saját projektek (${owned.length}/${FREE_ORGANIZATION_LIMIT})`} empty="Még nincs saját projekted. Hozz létre egyet az „Új projekt” gombbal." orgs={owned} />
        <OrgSection title="Ahol tag vagyok" empty="Még nem vagy tagja más projektnek. Csatlakozz meghívóval vagy meghívólinkkel." orgs={joined} />
      </main>
    </div>
  );
}

interface OrgSectionProps {
  title: string;
  /** Shown when there are no organizations in the section. */
  empty: string;
  orgs: { id: string; name: string; slug: string; role: string; memberCount: number }[];
}

function OrgSection({ title, empty, orgs }: OrgSectionProps) {
  return (
    <section className="grid gap-3">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      {orgs.length === 0 && (
        <Empty className="border p-6 md:p-6">
          <EmptyDescription>{empty}</EmptyDescription>
        </Empty>
      )}
      <ul className="grid gap-3 empty:hidden sm:grid-cols-2">
        {orgs.map((org) => (
          <li key={org.id}>
            <Item variant="outline" asChild className="w-full flex-nowrap text-left hover:border-brand/50 hover:bg-accent/50">
              <Link to="/$orgSlug" params={{ orgSlug: org.slug }}>
                <ItemMedia className="size-10 rounded-lg bg-primary font-semibold text-primary-foreground" aria-hidden>
                  {org.name[0]?.toUpperCase()}
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="line-clamp-1">{org.name}</ItemTitle>
                  <ItemDescription>
                    {roleLabel(org.role)} · {org.memberCount} tag
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <ChevronRightIcon className="size-4 text-muted-foreground" />
                </ItemActions>
              </Link>
            </Item>
          </li>
        ))}
      </ul>
    </section>
  );
}
