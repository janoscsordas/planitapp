import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { organizationsQuery, requireSession, userInvitationsQuery } from "@/lib/session";
import { ArrowLeftIcon, ChevronRightIcon, MailIcon, PlusIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { AuthPage, textLink } from "@/components/auth/auth-page";
import { CreateOrgForm } from "@/components/projects/create-org-form";
import { InvitationList, InviteLinkForm } from "@/components/projects/join-team";

export const Route = createFileRoute("/_auth/onboarding")({
  beforeLoad: async ({ context, location }) => ({ session: await requireSession(context.queryClient, location.href) }),
  component: OnboardingPage,
});

type Step = "choose" | "join" | "create";

function OnboardingPage() {
  const { session } = Route.useRouteContext();
  const { data: orgs = [] } = useQuery(organizationsQuery);
  const [step, setStep] = useState<Step>("choose");

  if (step === "join") return <JoinStep email={session.user.email} onBack={() => setStep("choose")} />;
  if (step === "create") return <CreateStep onBack={() => setStep("choose")} />;

  return (
    <AuthPage
      title={`Üdv, ${session.user.name}!`}
      description="Hogyan szeretnél kezdeni?"
      footer={
        orgs.length > 0 && (
          <Link to="/projects" className={textLink}>
            Vissza az alkalmazásba
          </Link>
        )
      }
    >
      <ChoiceButton
        icon={UsersIcon}
        title="Csatlakozás egy csapathoz"
        description="Fogadj el egy meghívót, vagy használj meghívólinket."
        onClick={() => setStep("join")}
      />
      <ChoiceButton
        icon={PlusIcon}
        title="Projekt létrehozása"
        description="Kezdj tiszta lappal, és hívd meg a csapatod."
        onClick={() => setStep("create")}
      />
    </AuthPage>
  );
}

function ChoiceButton({
  icon: Icon,
  title,
  description,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <Item variant="outline" asChild className="w-full flex-nowrap text-left hover:border-brand/50 hover:bg-accent/50">
      <button type="button" onClick={onClick}>
        <ItemMedia variant="icon">
          <Icon className="text-brand" />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>{title}</ItemTitle>
          <ItemDescription>{description}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <ChevronRightIcon className="size-4 text-muted-foreground" />
        </ItemActions>
      </button>
    </Item>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className="mb-4 -ml-2.5 justify-self-start text-muted-foreground">
      <ArrowLeftIcon /> Vissza
    </Button>
  );
}

function JoinStep({ email, onBack }: { email: string; onBack: () => void }) {
  // Poll so an invitation sent while the user waits shows up without a reload.
  const invitations = useQuery({ ...userInvitationsQuery, refetchInterval: 10_000 });
  return (
    <div className="grid">
      <BackButton onClick={onBack} />
      <AuthPage title="Csatlakozás egy csapathoz">
        <h2 className="text-sm font-medium">Meghívóid</h2>
        {invitations.data && invitations.data.length > 0 ? (
          <InvitationList invitations={invitations.data} />
        ) : (
          <Empty className="border p-6 md:p-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MailIcon />
              </EmptyMedia>
              <EmptyTitle>Még nincs meghívód</EmptyTitle>
              <EmptyDescription>
                Kérj meghívót a csapatod adminisztrátorától erre a címre: <strong className="text-foreground">{email}</strong>. Itt fog megjelenni.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        <h2 className="mt-3 text-sm font-medium">Van meghívólinked?</h2>
        <InviteLinkForm />
      </AuthPage>
    </div>
  );
}

function CreateStep({ onBack }: { onBack: () => void }) {
  return (
    <div className="grid">
      <BackButton onClick={onBack} />
      <AuthPage title="Projekt létrehozása" description="A csapatod közös helye a feladatoknak, hibajegyeknek és a chatnek.">
        <CreateOrgForm />
      </AuthPage>
    </div>
  );
}
