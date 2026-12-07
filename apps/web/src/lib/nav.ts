import {
  Building2Icon,
  CircleDotIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  MessagesSquareIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";

/** Single source for the sidebar and the dashboard cards. `comingSoon` marks areas that have no backend yet. */
export const workspaceNav = [
  { to: "/tasks", label: "Feladatok", icon: ListTodoIcon, description: "Tervezd meg, oszd ki és végezd el a csapat munkáját." },
  { to: "/issues", label: "Hibajegyek", icon: CircleDotIcon, description: "Jelentsd a hibákat, és kövesd őket a javításig.", comingSoon: true },
  { to: "/chat", label: "Chat", icon: MessagesSquareIcon, description: "Beszélgess valós időben a csapattársaiddal.", comingSoon: true },
] as const;

export const manageNav = [
  { to: "/members", label: "Tagok", icon: UsersIcon, description: "Hívj meg másokat, és kezeld a szerepköröket." },
  { to: "/organization", label: "Szervezet", icon: Building2Icon, description: "Név, URL-azonosító és egyéb beállítások." },
  { to: "/settings", label: "Fiók", icon: SettingsIcon, description: "Profil, e-mail-cím és jelszó." },
] as const;

export const homeNav = { to: "/dashboard", label: "Áttekintés", icon: LayoutDashboardIcon } as const;
