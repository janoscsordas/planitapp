import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { createOrgSchema, parseInviteToken, slugify } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { validate, type FieldErrors } from "@/lib/form";
import { organizationsQuery, refreshAuth, requireSession, userInvitationsQuery } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export const Route = createFileRoute("/_auth/onboarding")({
  beforeLoad: async ({ context, location }) => ({ session: await requireSession(context.queryClient, location.href) }),
  component: OnboardingPage,
});

type Step = "choose" | "join" | "create";

function OnboardingPage() {
  const { session } = Route.useRouteContext();
  const { data: orgs = [] } = useQuery(organizationsQuery);
  const [step, setStep] = useState<Step>("choose");

  return (
    <div className="grid gap-4">
      {step === "choose" && (
        <>
          <div className="mb-2 text-center">
            <h1 className="text-xl font-semibold">Welcome, {session.user.name.split(" ")[0]}!</h1>
            <p className="mt-1 text-sm text-zinc-500">How do you want to get started?</p>
          </div>
          <ChoiceButton title="Join a team" description="Accept an invitation or use an invite link from a teammate." onClick={() => setStep("join")} />
          <ChoiceButton title="Create an organization" description="Start fresh and invite your team." onClick={() => setStep("create")} />
          {orgs.length > 0 && (
            <Link to="/dashboard" className="text-center text-sm text-zinc-500 underline">
              Back to the app
            </Link>
          )}
        </>
      )}
      {step === "join" && <JoinStep email={session.user.email} onBack={() => setStep("choose")} />}
      {step === "create" && <CreateStep onBack={() => setStep("choose")} />}
    </div>
  );
}

function ChoiceButton({ title, description, onClick }: { title: string; description: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group rounded-xl border border-zinc-200 bg-white p-5 text-left shadow-sm transition hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-zinc-900"
    >
      <span className="flex items-center justify-between font-semibold">
        {title}
        <span className="text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-zinc-900">→</span>
      </span>
      <span className="mt-1 block text-sm text-zinc-500">{description}</span>
    </button>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mb-4 text-sm text-zinc-500 hover:text-zinc-900">
      ← Back
    </button>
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
    if (!token) return setLinkError("That doesn't look like an invite link");
    void navigate({ to: "/join/$token", params: { token } });
  }

  return (
    <Card>
      <BackButton onClick={onBack} />
      <h1 className="text-xl font-semibold">Join a team</h1>

      <h2 className="mt-6 text-sm font-semibold">Your invitations</h2>
      {invitations.data && invitations.data.length > 0 ? (
        <ul className="mt-2 grid gap-2">
          {invitations.data.map((inv) => (
            <li key={inv.id}>
              <Link
                to="/accept-invitation/$invitationId"
                params={{ invitationId: inv.id }}
                className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-sm hover:bg-zinc-50"
              >
                <span>
                  {"organizationName" in inv && typeof inv.organizationName === "string" ? inv.organizationName : "An organization"}
                  <span className="text-zinc-500"> · {inv.role}</span>
                </span>
                <span className="font-medium">View →</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 rounded-lg bg-zinc-50 px-3 py-3 text-sm text-zinc-600">
          No invitations yet. Ask a team admin to invite <strong>{email}</strong>. It'll show up here automatically.
        </p>
      )}

      <h2 className="mt-6 text-sm font-semibold">Have an invite link?</h2>
      <form onSubmit={openLink} noValidate className="mt-2 grid gap-3">
        <Field
          label="Invite link"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setLinkError(undefined);
          }}
          error={linkError}
          placeholder="https://planitapp.hu/join/…"
        />
        <Button type="submit" variant="secondary" disabled={!link.trim()}>
          Open link
        </Button>
      </form>
    </Card>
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
      setFormError(error.message ?? "Could not create organization");
      return;
    }
    await refreshAuth(queryClient);
    await navigate({ to: "/dashboard" });
  }

  return (
    <Card>
      <BackButton onClick={onBack} />
      <h1 className="text-xl font-semibold">Create an organization</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-500">Organizations hold your team's projects, tasks and chats.</p>
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {formError && <Alert>{formError}</Alert>}
        <Field
          label="Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
          error={errors.name}
          placeholder="Acme Inc."
          autoFocus
        />
        <Field
          label="URL slug"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          error={errors.slug}
          placeholder="acme"
        />
        <Button type="submit" loading={loading}>
          Create organization
        </Button>
      </form>
    </Card>
  );
}
