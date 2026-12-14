import {
  Building2Icon,
  CircleDotIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  MessagesSquareIcon,
  UsersIcon,
} from "lucide-react";

/** Single source for the sidebar and the dashboard cards. `comingSoon` marks areas that have no backend yet. */
export const workspaceNav = [
  { to: "/$orgSlug/tasks", label: "Feladatok", icon: ListTodoIcon, description: "Tervezd meg, oszd ki és végezd el a csapat munkáját." },
  { to: "/$orgSlug/issues", label: "Hibajegyek", icon: CircleDotIcon, description: "Jelentsd a hibákat, és kövesd őket a javításig.", comingSoon: true },
  { to: "/$orgSlug/chat", label: "Chat", icon: MessagesSquareIcon, description: "Beszélgess valós időben a csapattársaiddal.", comingSoon: true },
] as const;

export const manageNav = [
  { to: "/$orgSlug/members", label: "Tagok", icon: UsersIcon, description: "Hívj meg másokat, és kezeld a szerepköröket." },
  { to: "/$orgSlug/project", label: "Projekt", icon: Building2Icon, description: "Név, URL-azonosító és egyéb beállítások." },
] as const;

export const homeNav = { to: "/$orgSlug", label: "Áttekintés", icon: LayoutDashboardIcon } as const;
