import { useState } from "react";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { ChevronRightIcon, LinkIcon, PlusIcon } from "lucide-react";
import { FREE_ORGANIZATION_LIMIT, roleLabel } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { membershipsQuery, requireSession, userInvitationsQuery } from "@/lib/session";
import { errorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { CreateOrgForm } from "@/components/create-org-form";
import { InvitationList, InviteLinkForm } from "@/components/join-team";
import { Logo } from "@/components/logo";
import { StatusAlert } from "@/components/status-alert";
import { ThemeToggle } from "@/components/theme-toggle";
import { HeaderUserMenu } from "@/components/user-menu";

/** Every organization the user owns or belongs to. Unlike the pages under /_app, it needs no active organization. */
export const Route = createFileRoute("/orgs")({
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
  const queryClient = useQueryClient();
  const [opening, setOpening] = useState<string | null>(null);

  const owned = orgs.filter((o) => o.role === "owner");
  const joined = orgs.filter((o) => o.role !== "owner");

  async function openOrg(organizationId: string) {
    setOpening(organizationId);
    const { error } = await authClient.organization.setActive({ organizationId });
    if (error) {
      setOpening(null);
      toast.error(errorMessage(error, "Nem sikerült megnyitni a szervezetet"));
      return;
    }
    queryClient.clear(); // all cached data is org-scoped
    await navigate({ to: "/dashboard" });
  }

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
          <h1 className="text-2xl font-semibold tracking-tight">Szervezeteim</h1>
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
                  <PlusIcon /> Új szervezet
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Szervezet létrehozása</DialogTitle>
                  <DialogDescription>A csapatod közös helye a feladatoknak, hibajegyeknek és a chatnek.</DialogDescription>
                </DialogHeader>
                {owned.length >= FREE_ORGANIZATION_LIMIT ? (
                  <StatusAlert tone="info">
                    Az ingyenes csomagban legfeljebb {FREE_ORGANIZATION_LIMIT} saját szervezeted lehet, és ezt már elérted. Új létrehozásához előbb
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

        <OrgSection title={`Saját szervezetek (${owned.length}/${FREE_ORGANIZATION_LIMIT})`} empty="Még nincs saját szervezeted. Hozz létre egyet az „Új szervezet” gombbal." orgs={owned} opening={opening} onOpen={openOrg} />
        <OrgSection title="Ahol tag vagyok" empty="Még nem vagy tagja más szervezetének. Csatlakozz meghívóval vagy meghívólinkkel." orgs={joined} opening={opening} onOpen={openOrg} />
      </main>
    </div>
  );
}

interface OrgSectionProps {
  title: string;
  /** Shown when there are no organizations in the section. */
  empty: string;
  orgs: { id: string; name: string; role: string; memberCount: number }[];
  /** Id of the organization being opened. */
  opening: string | null;
  onOpen: (id: string) => void;
}

function OrgSection({ title, empty, orgs, opening, onOpen }: OrgSectionProps) {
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
              <button type="button" disabled={opening !== null} onClick={() => onOpen(org.id)}>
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
                  {opening === org.id ? <Spinner /> : <ChevronRightIcon className="size-4 text-muted-foreground" />}
                </ItemActions>
              </button>
            </Item>
          </li>
        ))}
      </ul>
    </section>
  );
}
