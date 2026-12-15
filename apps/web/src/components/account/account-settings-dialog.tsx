import { useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { KeyRoundIcon, LinkIcon, MailIcon, Trash2Icon, UserIcon } from "lucide-react";
import { Tabs } from "radix-ui";
import { authClient, type Session } from "@/lib/auth-client";
import { sessionQuery } from "@/lib/session";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { ConnectionsCard } from "./connections-card";
import { DeleteAccountCard } from "./delete-account-card";
import { EmailCard } from "./email-card";
import { ChangePasswordCard, SetPasswordCard } from "./password-cards";
import { ProfileCard } from "./profile-card";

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
