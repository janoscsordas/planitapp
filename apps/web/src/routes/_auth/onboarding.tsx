import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { createOrgSchema, parseInviteToken, roleLabel, slugify } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, type FieldErrors } from "@/lib/form";
import { organizationsQuery, refreshAuth, requireSession, userInvitationsQuery } from "@/lib/session";
import { ArrowLeftIcon, ChevronRightIcon, MailIcon, PlusIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { FieldGroup } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { AuthPage, textLink } from "@/components/auth-page";
import { TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";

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
          <Link to="/dashboard" className={textLink}>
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
        title="Szervezet létrehozása"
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
  const navigate = useNavigate();
  // Poll so an invitation sent while the user waits shows up without a reload.
  const invitations = useQuery({ ...userInvitationsQuery, refetchInterval: 10_000 });
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | undefined>();

  function openLink(e: React.FormEvent) {
    e.preventDefault();
    const token = parseInviteToken(link);
    if (!token) return setLinkError("Ez nem tűnik meghívólinknek");
    void navigate({ to: "/join/$token", params: { token } });
  }

  return (
    <div className="grid">
      <BackButton onClick={onBack} />
      <AuthPage title="Csatlakozás egy csapathoz">
        <h2 className="text-sm font-medium">Meghívóid</h2>
        {invitations.data && invitations.data.length > 0 ? (
          <ItemGroup className="gap-2">
            {invitations.data.map((inv) => (
              <div key={inv.id} role="listitem">
                <Item variant="outline" size="sm" asChild>
                  <Link to="/accept-invitation/$invitationId" params={{ invitationId: inv.id }}>
                    <ItemContent>
                      <ItemTitle>
                        {"organizationName" in inv && typeof inv.organizationName === "string" ? inv.organizationName : "Egy szervezet"}
                      </ItemTitle>
                      <ItemDescription>{roleLabel(inv.role)}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      Megnyitás <ChevronRightIcon className="size-4" />
                    </ItemActions>
                  </Link>
                </Item>
              </div>
            ))}
          </ItemGroup>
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
        <form onSubmit={openLink} noValidate>
          <FieldGroup className="gap-5">
            <TextField
              label="Meghívólink"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setLinkError(undefined);
              }}
              error={linkError}
              placeholder="https://planitapp.hu/join/…"
            />
            <Button type="submit" variant="outline" disabled={!link.trim()}>
              Link megnyitása
            </Button>
          </FieldGroup>
        </form>
      </AuthPage>
    </div>
  );
}

function CreateStep({ onBack }: { onBack: () => void }) {
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(createOrgSchema, { name, slug });
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    setFormError(null);
    // Creating an organization also makes it the session's active organization.
    const { error } = await authClient.organization.create(data);
    setLoading(false);
    if (error) {
      setFormError(errorMessage(error, "Nem sikerült létrehozni a szervezetet"));
      return;
    }
    await refreshAuth(queryClient);
    await navigate({ to: "/dashboard" });
    toast.success(`Szervezet létrehozva: ${data.name}`);
  }

  return (
    <div className="grid">
      <BackButton onClick={onBack} />
      <AuthPage title="Szervezet létrehozása" description="A csapatod közös helye a feladatoknak, hibajegyeknek és a chatnek.">
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup className="gap-5">
            {formError && <StatusAlert>{formError}</StatusAlert>}
            <TextField
              label="Név"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              error={errors.name}
              placeholder="Minta Kft."
              autoFocus
            />
            <TextField
              label="URL-azonosító"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              error={errors.slug}
              placeholder="minta"
            />
            <LoadingButton type="submit" loading={loading}>
              Szervezet létrehozása
            </LoadingButton>
          </FieldGroup>
        </form>
      </AuthPage>
    </div>
  );
}
