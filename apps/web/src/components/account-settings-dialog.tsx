import { useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon, LinkIcon, MailIcon, Trash2Icon, UserIcon } from "lucide-react";
import { Tabs } from "radix-ui";
import { z } from "zod";
import { toast } from "sonner";
import { PASSWORD_MIN_LENGTH, emailSchema, passwordSchema, profileSetupSchema } from "@planit/shared";
import { authClient, type Session } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { sessionQuery } from "@/lib/session";
import { useUsernameCheck } from "@/lib/use-username-check";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { SectionBody, SectionCard, SectionFooter } from "@/components/section-card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { PasswordField, TextField } from "@/components/form-fields";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert, type Status } from "@/components/status-alert";
import { AvatarPicker } from "@/components/user-avatar";

const accountsQuery = queryOptions({
  queryKey: ["accounts"],
  queryFn: async () => {
    const { data, error } = await authClient.listAccounts();
    if (error) throw error;
    return data;
  },
});

const sections = [
  { id: "profile", label: "Profil", icon: UserIcon },
  { id: "email", label: "E-mail-cím", icon: MailIcon },
  { id: "password", label: "Jelszó", icon: KeyRoundIcon },
  { id: "connections", label: "Összekapcsolt fiókok", icon: LinkIcon },
  { id: "delete", label: "Fiók törlése", icon: Trash2Icon },
] as const;

export type SettingsSection = (typeof sections)[number]["id"];

export const isSettingsSection = (value: unknown): value is SettingsSection => sections.some((s) => s.id === value);

/**
 * Account settings, available on every page: opened by the `settings` search param (see routes/__root.tsx),
 * which names the section. So it can be linked to and survives the round trip to GitHub.
 */
export function AccountSettingsDialog({ section }: { section?: SettingsSection }) {
  const navigate = useNavigate();
  const open = !!section;
  const { data: session } = useQuery({ ...sessionQuery, enabled: open });
  // Stays on the last section while the dialog fades out.
  const [shown, setShown] = useState<SettingsSection>("profile");
  if (section && section !== shown) setShown(section);

  const show = (settings?: SettingsSection) =>
    navigate({
      to: ".",
      search: ({ settings: _, ...search }) => (settings ? { ...search, settings } : search),
      replace: true,
      resetScroll: false,
    });

  return (
    <Dialog open={open && !!session} onOpenChange={(open) => !open && void show()}>
      <DialogContent className="h-[min(40rem,calc(100dvh-3rem))] max-w-[calc(100%-3rem)] gap-0 overflow-hidden p-0 sm:max-w-[min(56rem,calc(100%-4rem))]">
        <Tabs.Root
          orientation="vertical"
          value={shown}
          onValueChange={(value) => isSettingsSection(value) && void show(value)}
          className="flex min-h-0 min-w-0 flex-col md:flex-row"
        >
          <div className="flex shrink-0 flex-col border-b bg-sidebar md:w-60 md:border-r md:border-b-0">
            <DialogHeader className="px-5 pt-5 pr-12 pb-3 text-left">
              <DialogTitle>Fiókbeállítások</DialogTitle>
              <DialogDescription className="sr-only">Profil, e-mail-cím és jelszó.</DialogDescription>
            </DialogHeader>
            <Tabs.List aria-label="Fiókbeállítások" className="flex gap-1 overflow-x-auto p-3 pt-1 md:flex-col">
              {sections.map(({ id, label, icon: Icon }) => (
                <Tabs.Trigger
                  key={id}
                  value={id}
                  className="group flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-sm whitespace-nowrap text-sidebar-foreground transition-colors outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[state=active]:bg-sidebar-accent data-[state=active]:font-medium data-[state=active]:text-sidebar-accent-foreground"
                >
                  <Icon className="size-4 shrink-0 group-data-[state=active]:text-brand" aria-hidden />
                  {label}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </div>
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 md:p-6 md:pt-12">{session && <Sections session={session} />}</div>
        </Tabs.Root>
      </DialogContent>
    </Dialog>
  );
}

function Sections({ session }: { session: Session }) {
  const { data: accounts, isPending } = useQuery(accountsQuery);
  const loading = isPending && <Spinner className="mx-auto" />;

  return (
    <>
      <Section id="profile">
        <ProfileCard session={session} />
      </Section>
      <Section id="email">
        <EmailCard session={session} />
      </Section>
      <Section id="password">
        {loading}
        {accounts && (accounts.some((a) => a.providerId === "credential") ? <ChangePasswordCard /> : <SetPasswordCard session={session} />)}
      </Section>
      <Section id="connections">
        {loading}
        {accounts && (
          <ConnectionsCard githubAccountId={accounts.find((a) => a.providerId === "github")?.id} canUnlink={accounts.length > 1} />
        )}
      </Section>
      <Section id="delete">
        <DeleteAccountCard session={session} />
      </Section>
    </>
  );
}

/** Stays mounted while hidden, so switching sections doesn't lose what was typed. */
function Section({ id, children }: { id: SettingsSection; children: ReactNode }) {
  return (
    <Tabs.Content value={id} forceMount className="rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=inactive]:hidden">
      {children}
    </Tabs.Content>
  );
}

function ProfileCard({ session }: { session: Session }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(session.user.name);
  const [username, setUsername] = useState(session.user.displayUsername ?? session.user.username ?? "");
  const check = useUsernameCheck(username, session.user.username);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(profileSetupSchema, { name, username });
    setErrors(errors ?? {});
    if (!data) return;
    if (check.status === "taken") return setErrors({ username: check.message });

    setLoading(true);
    const usernameChanged = data.username !== (session.user.displayUsername ?? session.user.username);
    const { error } = await authClient.updateUser({
      name: data.name,
      ...(usernameChanged ? { username: data.username, displayUsername: data.username } : {}),
    });
    setLoading(false);
    if (error?.code === "USERNAME_IS_ALREADY_TAKEN") return setErrors({ username: "Ez a felhasználónév már foglalt" });
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült menteni a profilod"));
      return;
    }
    toast.success("Profil mentve");
    await queryClient.invalidateQueries({ queryKey: ["session"] });
  }

  return (
    <SectionCard title="Profil">
      <form onSubmit={onSubmit} noValidate>
        <SectionBody>
          <div className="grid max-w-md gap-5">
            <AvatarPicker
              name={session.user.name}
              image={session.user.image}
              onChange={() => queryClient.invalidateQueries({ queryKey: ["session"] })}
            />
            <TextField label="Teljes név" placeholder="Kovács Anna" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
            <TextField
              label="Felhasználónév"
              placeholder="kovacsanna"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={errors.username ?? (check.status === "taken" || check.status === "invalid" ? check.message : undefined)}
              hint={check.status === "checking" ? "Ellenőrzés…" : "A felhasználóneveddel is bejelentkezhetsz."}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
        </SectionBody>
        <SectionFooter>
          <LoadingButton type="submit" loading={loading} disabled={check.status === "checking"}>
            Mentés
          </LoadingButton>
        </SectionFooter>
      </form>
    </SectionCard>
  );
}

function EmailCard({ session }: { session: Session }) {
  const [status, setStatus] = useState<Status>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(z.object({ newEmail: emailSchema }), formValues(form));
    setErrors(errors ?? {});
    if (!data) return;
    if (data.newEmail === session.user.email) {
      setErrors({ newEmail: "Már most is ez az e-mail-címed" });
      return;
    }
    setLoading(true);
    const { error } = await authClient.changeEmail({
      newEmail: data.newEmail,
      callbackURL: "/email-verified?next=/settings",
    });
    setLoading(false);
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült módosítani az e-mail-címet"));
      return;
    }
    form.reset();
    setStatus({
      tone: "info",
      text: session.user.emailVerified
        ? `Jóváhagyó linket küldtünk a jelenlegi címedre (${session.user.email}). Miután jóváhagytad, megerősítő linket küldünk az új címre (${data.newEmail}).`
        : `Megerősítő linket küldtünk ide: ${data.newEmail}`,
    });
  }

  return (
    <SectionCard
      title="E-mail-cím"
      description={
        <>
          Jelenlegi: <strong className="font-medium text-foreground">{session.user.email}</strong>{" "}
          {session.user.emailVerified ? "· megerősítve" : "· nincs megerősítve"}
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <SectionBody>
          <div className="grid max-w-md gap-5">
            {status && <StatusAlert tone={status.tone}>{status.text}</StatusAlert>}
            <TextField label="Új e-mail-cím" placeholder="nev@pelda.hu" name="newEmail" type="email" autoComplete="email" error={errors.newEmail} />
          </div>
        </SectionBody>
        <SectionFooter>
          <LoadingButton type="submit" loading={loading}>
            E-mail-cím módosítása
          </LoadingButton>
        </SectionFooter>
      </form>
    </SectionCard>
  );
}

const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Add meg a jelenlegi jelszavad"), newPassword: passwordSchema, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], message: "A két jelszó nem egyezik" });

function ChangePasswordCard() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(changePasswordSchema, formValues(form));
    setErrors(errors ?? {});
    if (!data) return;
    setLoading(true);
    const { error } = await authClient.changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
      revokeOtherSessions: true,
    });
    setLoading(false);
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült módosítani a jelszót"));
      return;
    }
    form.reset();
    toast.success("Jelszó módosítva", { description: "A többi eszközödön kijelentkeztettünk." });
  }

  return (
    <SectionCard title="Jelszó">
      <form onSubmit={onSubmit} noValidate>
        <SectionBody>
          <div className="grid max-w-md gap-5">
            <PasswordField label="Jelenlegi jelszó" name="currentPassword" autoComplete="current-password" error={errors.currentPassword} />
            <PasswordField
              label="Új jelszó"
              name="newPassword"
              autoComplete="new-password"
              error={errors.newPassword}
              hint={`Legalább ${PASSWORD_MIN_LENGTH} karakter`}
            />
            <PasswordField label="Új jelszó még egyszer" name="confirm" autoComplete="new-password" error={errors.confirm} />
          </div>
        </SectionBody>
        <SectionFooter>
          <LoadingButton type="submit" loading={loading}>
            Jelszó módosítása
          </LoadingButton>
        </SectionFooter>
      </form>
    </SectionCard>
  );
}

/** GitHub-only users have no password; a reset link lets them add one. */
function SetPasswordCard({ session }: { session: Session }) {
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(false);

  return (
    <SectionCard title="Jelszó" description="GitHub-fiókkal jelentkezel be. Állíts be jelszót, hogy e-mail-címmel is be tudj lépni.">
      <SectionBody>
        {status && <StatusAlert tone={status.tone}>{status.text}</StatusAlert>}
        <LoadingButton
          variant="outline"
          loading={loading}
          className="justify-self-start"
          onClick={async () => {
            setLoading(true);
            const { error } = await authClient.requestPasswordReset({ email: session.user.email, redirectTo: "/reset-password" });
            setLoading(false);
            if (error) toast.error(errorMessage(error, "Nem sikerült elküldeni az e-mailt"));
            else setStatus({ tone: "info", text: `Elküldtük a jelszó beállításához szükséges linket ide: ${session.user.email}` });
          }}
        >
          Jelszóbeállító link kérése
        </LoadingButton>
      </SectionBody>
    </SectionCard>
  );
}

function ConnectionsCard({ githubAccountId, canUnlink }: { githubAccountId?: string; canUnlink: boolean }) {
  const githubLinked = !!githubAccountId;
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  return (
    <SectionCard title="Összekapcsolt fiókok">
      <SectionBody>
        <Item variant="outline" size="sm">
          <ItemContent>
            <ItemTitle>GitHub</ItemTitle>
            <ItemDescription>{githubLinked ? "Összekapcsolva" : "Nincs összekapcsolva"}</ItemDescription>
          </ItemContent>
          <ItemActions>
            {githubLinked ? (
              <LoadingButton
                variant="outline"
                size="sm"
                loading={loading}
                disabled={!canUnlink}
                title={canUnlink ? undefined : "Előbb állíts be jelszót, hogy később is be tudj lépni"}
                onClick={async () => {
                  setLoading(true);
                  const { error } = await authClient.unlinkAccount({ accountId: githubAccountId! });
                  setLoading(false);
                  if (error) toast.error(errorMessage(error, "Nem sikerült leválasztani a GitHub-fiókot"));
                  else toast.success("GitHub-fiók leválasztva");
                  await queryClient.invalidateQueries({ queryKey: ["accounts"] });
                }}
              >
                Leválasztás
              </LoadingButton>
            ) : (
              <LoadingButton
                variant="outline"
                size="sm"
                loading={loading}
                onClick={async () => {
                  setLoading(true);
                  // Come back to this page with the dialog still open.
                  const callbackURL = window.location.pathname + window.location.search;
                  const { error } = await authClient.linkSocial({ provider: "github", callbackURL });
                  if (error) {
                    setLoading(false);
                    toast.error(errorMessage(error, "A GitHub most nem érhető el"));
                  }
                }}
              >
                Összekapcsolás
              </LoadingButton>
            )}
          </ItemActions>
        </Item>
      </SectionBody>
    </SectionCard>
  );
}

function DeleteAccountCard({ session }: { session: Session }) {
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(false);

  return (
    <SectionCard
      danger
      title="Fiók törlése"
      description="Véglegesen törli a fiókodat. Előbb töröld vagy add át a tulajdonodban lévő szervezeteket."
    >
      <SectionBody>
        {status && <StatusAlert tone={status.tone}>{status.text}</StatusAlert>}
        <ConfirmDialog
          title="Törlöd a fiókodat?"
          description="E-mailben küldünk egy megerősítő linket. A fiókod a link megnyitásakor törlődik."
          confirmLabel="Fiók törlése"
          trigger={
            <LoadingButton variant="destructive" loading={loading} className="justify-self-start">
              Fiók törlése
            </LoadingButton>
          }
          onConfirm={async () => {
            setLoading(true);
            const { error } = await authClient.deleteUser({ callbackURL: "/account-deleted" });
            setLoading(false);
            if (error) toast.error(errorMessage(error, "Nem sikerült törölni a fiókot"));
            else setStatus({ tone: "info", text: `A törlés megerősítéséhez nyisd meg a linket, amelyet ide küldtünk: ${session.user.email}` });
          }}
        />
      </SectionBody>
    </SectionCard>
  );
}
