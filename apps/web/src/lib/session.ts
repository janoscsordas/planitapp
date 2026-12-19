import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { api, unwrap } from "./api";
import { authClient } from "./auth-client";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async () => {
    const { data, error } = await authClient.getSession();
    if (error) throw error;
    return data ?? null;
  },
  staleTime: 60_000,
});

export const organizationsQuery = queryOptions({
  queryKey: ["organizations"],
  queryFn: async () => {
    const { data, error } = await authClient.organization.list();
    if (error) throw error;
    return data;
  },
  staleTime: 60_000,
});

/** The user's organizations with their role in each. Shares the "organizations" prefix, so it's refreshed together with the list above. */
export const membershipsQuery = queryOptions({
  queryKey: ["organizations", "memberships"],
  queryFn: async () => (await unwrap(api.me.organizations.$get())).organizations,
});

/** Only allow same-site relative redirects (prevents open redirects via ?redirect=). */
export function safeRedirect(target: unknown, fallback = "/projects"): string {
  // Browsers read "/\\evil.com" (and the same with tabs or newlines in it) as "//evil.com", so let the URL parser decide.
  if (typeof target !== "string" || !target.startsWith("/")) return fallback;
  try {
    const url = new URL(target, window.location.origin);
    // A path that starts with "//" would itself be read as another host, e.g. from "/./\\evil.com".
    if (url.origin !== window.location.origin || url.pathname.startsWith("//")) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

/** Call after sign in / sign out / org switch so guards and UI pick up the new state. */
export async function refreshAuth(queryClient: QueryClient) {
  // Remove rather than invalidate: route guards query with staleTime "static", which happily returns
  // stale-but-cached data (e.g. a null session or an empty org list) instead of refetching.
  queryClient.removeQueries({ queryKey: ["session"] });
  queryClient.removeQueries({ queryKey: ["organizations"] });
  queryClient.removeQueries({ queryKey: ["user-invitations"] });
}

/**
 * Signed-in guard. By default also requires a finished account setup (a username),
 * sending new users to /welcome first and back here afterwards.
 */
export async function requireSession(
  queryClient: QueryClient,
  currentHref: string,
  { requireProfile = true }: { requireProfile?: boolean } = {},
) {
  const session = await queryClient.query({ ...sessionQuery, staleTime: "static" });
  if (!session) throw redirect({ to: "/login", search: { redirect: currentHref } });
  if (requireProfile && !session.user.username) throw redirect({ to: "/welcome", search: { redirect: currentHref } });
  return session;
}

export async function redirectIfSignedIn(queryClient: QueryClient, target?: string) {
  const session = await queryClient.query({ ...sessionQuery, staleTime: "static" });
  if (session) throw redirect({ to: safeRedirect(target) });
}

export const activeOrganizationQuery = (organizationId: string) =>
  queryOptions({
    queryKey: ["organization", organizationId],
    queryFn: async () => {
      const { data, error } = await authClient.organization.getFullOrganization({ query: { organizationId } });
      if (error) throw error;
      return data;
    },
    staleTime: 30_000,
  });

export const userInvitationsQuery = queryOptions({
  queryKey: ["user-invitations"],
  queryFn: async () => {
    const { data, error } = await authClient.organization.listUserInvitations();
    if (error) throw error;
    return data.filter((i) => i.status === "pending");
  },
});
