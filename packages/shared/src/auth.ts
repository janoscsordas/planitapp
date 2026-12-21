import { z } from "zod";

/** How many organizations a user on the free tier can own. There are no paid tiers yet, so it applies to everyone. */
export const FREE_ORGANIZATION_LIMIT = 3;

/**
 * How many members a project on the free tier can have, its owner included. Pending email invitations count too when
 * inviting, so that everyone invited can join. Projects that already had more keep their members.
 */
export const FREE_MEMBER_LIMIT = 8;

/** Roles a member can hold inside an organization. Matches Better Auth's defaults. */
export const ORG_ROLES = ["owner", "admin", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

const ROLE_LABELS: Record<string, string> = { owner: "Tulajdonos", admin: "Adminisztrátor", member: "Tag" };

/** Display name of a role. */
export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

/** Roles that can be assigned through an invitation (ownership is transferred, not invited). */
export const INVITABLE_ROLES = ["admin", "member"] as const satisfies readonly OrgRole[];

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const emailSchema = z.email("Adj meg egy érvényes e-mail-címet").trim().toLowerCase();

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `A jelszó legalább ${PASSWORD_MIN_LENGTH} karakter legyen`)
  .max(PASSWORD_MAX_LENGTH, `A jelszó legfeljebb ${PASSWORD_MAX_LENGTH} karakter lehet`);

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Add meg a neved").max(100, "A név legfeljebb 100 karakter lehet"),
  email: emailSchema,
  password: passwordSchema,
});

export const signInSchema = z.object({
  /** Email address or username. */
  identifier: z.string().trim().min(1, "Add meg az e-mail-címed vagy a felhasználóneved"),
  password: z.string().min(1, "Add meg a jelszavad"),
});

/**
 * Organizations live at /<slug>, so a slug can't be the first part of any other address.
 * Add new top-level routes here. The last line is kept free for later.
 */
const RESERVED_SLUGS = new Set([
  ...["login", "signup", "forgot-password", "reset-password", "verify-email", "email-verified", "account-deleted"],
  ...["welcome", "onboarding", "join", "accept-invitation", "projects", "settings"],
  ...["dashboard", "tasks", "issues", "chat", "members", "organization", "orgs"], // old addresses, redirected by the web app
  ...["api", "assets", "src", "uploads"],
  ...["admin", "about", "billing", "blog", "contact", "docs", "help", "pricing", "privacy", "support", "terms"],
]);

export const orgSlugSchema = z
  .string()
  .trim()
  .min(2, "Az URL-azonosító legalább 2 karakter legyen")
  .max(48, "Az URL-azonosító legfeljebb 48 karakter lehet")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Csak ékezet nélküli kisbetűt, számot és kötőjelet használj")
  .refine((slug) => !RESERVED_SLUGS.has(slug), "Ez az URL-azonosító nem használható, válassz másikat");

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, "A név legalább 2 karakter legyen").max(80, "A név legfeljebb 80 karakter lehet"),
  slug: orgSlugSchema,
});

export const inviteMemberSchema = z.object({
  email: emailSchema,
  role: z.enum(INVITABLE_ROLES),
});

/** "Acme Corp!" -> "acme-corp" */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;

/** Mirrors Better Auth's username plugin rules (it lowercases on save). */
export const usernameSchema = z
  .string()
  .trim()
  .min(USERNAME_MIN_LENGTH, `A felhasználónév legalább ${USERNAME_MIN_LENGTH} karakter legyen`)
  .max(USERNAME_MAX_LENGTH, `A felhasználónév legfeljebb ${USERNAME_MAX_LENGTH} karakter lehet`)
  .regex(/^[a-zA-Z0-9_.]+$/, "Csak ékezet nélküli betűt, számot, aláhúzást és pontot használj");

export const profileSetupSchema = z.object({
  name: z.string().trim().min(1, "Add meg a neved").max(100, "A név legfeljebb 100 karakter lehet"),
  username: usernameSchema,
});

/** Avatars are resized client-side, so anything bigger than this is not from our UI. */
/** The uploaded avatar: what the browser makes of the picked photo (AVATAR_SIZE_PX square, WebP), so a few dozen KB. */
export const AVATAR_MAX_BYTES = 512 * 1024;
/** The photo picked for an avatar, before it's cropped and shrunk in the browser. It never leaves the device. */
export const AVATAR_SOURCE_MAX_BYTES = 10 * 1024 * 1024;
export const AVATAR_SIZE_PX = 256;
