import { keepPreviousData, queryOptions, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { CreateIssueInput, Issue, IssueStatus, ListIssuesQuery, UpdateIssueInput } from "@planit/shared";
import { api, inOrg, unwrap } from "./api";
import { notificationsQuery } from "./notifications";
import { errorMessage } from "./utils";

/*
 * Lists, single ones and labels live under ["issues", organizationId], so they can be refetched together.
 * All of them are kept current by the WebSocket (lib/realtime.ts).
 */

const issuesKey = (organizationId: string) => ["issues", organizationId];
const listKey = (organizationId: string) => [...issuesKey(organizationId), "list"];
const issueKey = (organizationId: string, id: string) => [...issuesKey(organizationId), "one", id];

/** Only what's set, so equal filters share a cache entry. */
export interface IssueFilters {
  page?: number;
  status?: IssueStatus | "all";
  label?: string;
  q?: string;
}

export const issuesQuery = (organizationId: string, { page = 1, status = "open", label, q }: IssueFilters) => {
  const query: Record<keyof ListIssuesQuery, string | undefined> = { page: String(page), status, label, q: q || undefined };
  return queryOptions({
    queryKey: [...listKey(organizationId), { page, status, label, q }],
    queryFn: async () => {
      const defined = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined));
      return unwrap(api.issues.$get({ query: defined }, inOrg(organizationId)));
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData, // no flash of nothing when paging
  });
};

export const issueQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: issueKey(organizationId, id),
    queryFn: async (): Promise<Issue> => (await unwrap(api.issues[":id"].$get({ param: { id } }, inOrg(organizationId)))).issue,
    staleTime: 60_000,
    retry: (count, error) => (error as { status?: number }).status !== 404 && count < 2,
  });

export const issueLabelsQuery = (organizationId: string) =>
  queryOptions({
    queryKey: [...issuesKey(organizationId), "labels"],
    queryFn: async () => (await unwrap(api.issues.labels.$get({}, inOrg(organizationId)))).labels,
    staleTime: 60_000,
  });

/** Unless what we have is newer (HTTP responses and WebSocket messages can arrive in any order). The lists are asked for again. */
export function putIssue(queryClient: QueryClient, organizationId: string, issue: Issue) {
  queryClient.setQueryData<Issue>(issueKey(organizationId, issue.id), (current) =>
    current && current.updatedAt > issue.updatedAt ? { ...current, commentCount: issue.commentCount } : issue,
  );
  void queryClient.invalidateQueries({ queryKey: listKey(organizationId) });
  void queryClient.invalidateQueries({ queryKey: issueLabelsQuery(organizationId).queryKey });
}

export function dropIssue(queryClient: QueryClient, organizationId: string, id: string) {
  // An open page then asks for it again, and finds out that it's gone.
  queryClient.removeQueries({ queryKey: issueKey(organizationId, id) });
  void queryClient.invalidateQueries({ queryKey: listKey(organizationId) });
  void queryClient.invalidateQueries({ queryKey: issueLabelsQuery(organizationId).queryKey });
}

/** Everything about them, e.g. after a task they point to was deleted. */
export const refetchIssues = (queryClient: QueryClient, organizationId: string) =>
  queryClient.invalidateQueries({ queryKey: issuesKey(organizationId) });

export function useIssueMutations(organizationId: string) {
  const queryClient = useQueryClient();
  const org = inOrg(organizationId);
  const put = (issue: Issue) => putIssue(queryClient, organizationId, issue);

  return {
    create: useMutation({
      mutationFn: async (json: CreateIssueInput) => (await unwrap(api.issues.$post({ json }, org))).issue,
      onSuccess: (issue) => {
        put(issue);
        toast.success(`Hibajegy létrehozva: #${issue.number}`);
      },
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült létrehozni a hibajegyet")),
    }),

    edit: useMutation({
      mutationFn: async ({ id, changes }: { id: string; changes: UpdateIssueInput }) =>
        (await unwrap(api.issues[":id"].$patch({ param: { id }, json: changes }, org))).issue,
      onSuccess: (issue) => {
        put(issue);
        toast.success("Hibajegy mentve");
      },
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült menteni a hibajegyet")),
    }),

    setStatus: useMutation({
      mutationFn: async ({ id, status }: { id: string; status: IssueStatus }) =>
        (await unwrap(api.issues[":id"].status.$put({ param: { id }, json: { status } }, org))).issue,
      onSuccess: (issue) => {
        put(issue);
        toast.success(issue.status === "closed" ? "Hibajegy lezárva" : "Hibajegy újranyitva");
      },
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült módosítani a hibajegy állapotát")),
    }),

    remove: useMutation({
      mutationFn: (id: string) => unwrap(api.issues[":id"].$delete({ param: { id } }, org)),
      onSuccess: (_, id) => {
        dropIssue(queryClient, organizationId, id);
        toast.success("Hibajegy törölve");
      },
      onError: (error) => toast.error(errorMessage(error, "Nem sikerült törölni a hibajegyet")),
    }),
  };
}

/** Its mentions of them have been seen. Not worth an error message. */
export async function markIssueRead(queryClient: QueryClient, organizationId: string, id: string) {
  await unwrap(api.issues[":id"].read.$put({ param: { id } }, inOrg(organizationId))).catch(() => {});
  void queryClient.invalidateQueries({ queryKey: notificationsQuery(organizationId).queryKey });
}

/** Everyone in the project gets the same color for the same label, as light or dark as the theme's green. */
export function labelColor(label: string) {
  let hash = 0;
  for (const char of label) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `oklch(from var(--brand) l c ${hash % 360})`;
}

/** Creator, admins and the owner. */
export const canManageIssue = (issue: Issue, userId: string, isAdmin: boolean) => isAdmin || issue.author?.id === userId;
