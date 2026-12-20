import type { ComponentProps, ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2Icon, FileTextIcon, LogOutIcon, SettingsIcon } from "lucide-react";
import { authClient, type Session } from "@/lib/auth-client";
import { organizationsQuery, refreshAuth, sessionQuery } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";

interface UserMenuProps extends Pick<ComponentProps<typeof DropdownMenuContent>, "side" | "align"> {
  /** The button that opens the menu. */
  trigger: ReactNode;
  /** Called when a menu item is picked, e.g. to close the panel the menu is in. */
  onSelect?: () => void;
}

/** Account menu. Works on any page where the user is signed in. */
export function UserMenu({ trigger, onSelect, side, align }: UserMenuProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: orgs } = useQuery(organizationsQuery);

  async function signOut() {
    await authClient.signOut();
    await refreshAuth(queryClient);
    queryClient.clear();
    await navigate({ to: "/login" });
    toast.success("Kijelentkeztél");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align} className="min-w-52">
        {/* Without organizations, /projects would only lead to /onboarding. */}
        {orgs && orgs.length > 0 && (
          <DropdownMenuItem asChild onSelect={onSelect}>
            <Link to="/projects">
              <Building2Icon /> Projektjeim
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => {
            onSelect?.();
            void navigate({ to: ".", search: (search) => ({ ...search, settings: "profile" }), resetScroll: false });
          }}
        >
          <SettingsIcon /> Fiókbeállítások
        </DropdownMenuItem>
        {/* Signed-in users never see the landing page's footer. The terms link on to the privacy policy. */}
        <DropdownMenuItem asChild onSelect={onSelect}>
          <Link to="/terms">
            <FileTextIcon /> ÁSZF és adatvédelem
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOutIcon /> Kijelentkezés
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The account menu behind a round avatar button, for page headers. */
export function HeaderUserMenu({ session: initialSession }: { session: Session }) {
  // Live session so profile edits (avatar, name) show up immediately.
  const { user } = useQuery(sessionQuery).data ?? initialSession;
  return (
    <UserMenu
      align="end"
      trigger={
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Fiókmenü">
          <UserAvatar name={user.name} image={user.image} size="sm" />
        </Button>
      }
    />
  );
}
