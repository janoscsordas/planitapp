import { z } from "zod";

export const ISSUE_STATUSES = ["open", "closed"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = { open: "Nyitott", closed: "Lezárt" };

/** Issues per page of the list. */
export const ISSUES_PAGE_SIZE = 25;
export const ISSUE_LABELS_MAX = 10;
export const ISSUE_LABEL_MAX_LENGTH = 30;

/** Offered when creating one, besides the labels the project already uses. */
export const SUGGESTED_ISSUE_LABELS = ["hiba", "fejlesztés", "kérdés", "dokumentáció", "sürgős"] as const;

type Person = { id: string; name: string; image: string | null };

/** A hibajegy as sent over HTTP and WebSocket. */
export interface Issue {
  id: string;
  /** Counts up from 1 in each project, shown as #12. */
  number: number;
  title: string;
  description: string;
  /** Lowercase, in the order they were given. */
  labels: string[];
  status: IssueStatus;
  /** The task it's about. Null when there's none, or it has been deleted. */
  task: { id: string; title: string } | null;
  /** Null when the account was deleted. */
  author: Person | null;
  closedBy: Person | null;
  /** Messages in its thread. */
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

const label = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "A címke nem lehet üres")
  .max(ISSUE_LABEL_MAX_LENGTH, `Egy címke legfeljebb ${ISSUE_LABEL_MAX_LENGTH} karakter lehet`);

const fields = {
  title: z.string().trim().min(1, "Add meg a hibajegy címét").max(200, "A cím legfeljebb 200 karakter lehet"),
  description: z.string().trim().max(10_000, "A leírás legfeljebb 10 000 karakter lehet"),
  labels: z
    .array(label)
    .max(ISSUE_LABELS_MAX, `Legfeljebb ${ISSUE_LABELS_MAX} címke adható meg`)
    .transform((labels) => [...new Set(labels)]),
  taskId: z.string().max(64).nullable(),
};

export const createIssueSchema = z.object({
  ...fields,
  description: fields.description.default(""),
  labels: fields.labels.default([]),
  taskId: fields.taskId.default(null),
});
export type CreateIssueInput = z.input<typeof createIssueSchema>;

export const updateIssueSchema = z.object(fields).partial();
export type UpdateIssueInput = z.input<typeof updateIssueSchema>;

export const setIssueStatusSchema = z.object({ status: z.enum(ISSUE_STATUSES) });

export const listIssuesSchema = z.object({
  page: z.coerce.number().int().positive().max(100_000).default(1),
  /** "all" for both. */
  status: z.enum([...ISSUE_STATUSES, "all"]).default("open"),
  label: label.optional(),
  q: z.string().trim().max(200).optional(),
});
export type ListIssuesQuery = z.input<typeof listIssuesSchema>;
