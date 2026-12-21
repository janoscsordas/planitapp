import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization, username } from "better-auth/plugins";
import { and, asc, eq } from "drizzle-orm";
import { db } from "./db";
import * as schema from "./db/schema";
import { env, isProd } from "./env";
import { ipAddressOptions } from "./lib/client-ip";
import { emails, sendEmailInBackground } from "./lib/email";
import { publish, revalidateSockets } from "./realtime/hub";
import {
  FREE_MEMBER_LIMIT,
  FREE_ORGANIZATION_LIMIT,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  orgSlugSchema,
  usernameSchema,
} from "@planit/shared";

/** Auth endpoints after which somebody may have lost their session or membership. */
const REVOKING_PATHS = new Set([
  "/sign-out",
  "/change-password",
  "/reset-password",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/delete-user/callback",
  "/organization/leave",
  "/organization/remove-member",
  "/organization/delete",
]);
/** Auth endpoints that change what members see about their organization. */
const ORGANIZATION_PATHS = new Set([
  "/update-user",
  "/organization/update",
  "/organization/leave",
  "/organization/remove-member",
  "/organization/update-member-role",
  "/organization/invite-member",
  "/organization/cancel-invitation",
  "/organization/accept-invitation",
  "/organization/reject-invitation",
]);

/**
 * The organizations an auth action that succeeded has changed. Taken from what the action itself worked on,
 * never only from the request: the body can name any organization, also on endpoints that don't use it.
 */
async function changedOrganizations(
  path: string,
  body: { organizationId?: unknown } | undefined,
  returned: unknown,
  session: { user: { id: string }; session: { activeOrganizationId?: string | null } } | null,
): Promise<string[]> {
  const result = returned as { organizationId?: unknown; invitation?: { organizationId?: unknown } } | null;
  switch (path) {
    // Their name and picture show in every organization they're in.
    case "/update-user": {
      if (!session) return [];
      const rows = await db
        .select({ id: schema.member.organizationId })
        .from(schema.member)
        .where(eq(schema.member.userId, session.user.id));
      return rows.map((r) => r.id);
    }
    case "/organization/accept-invitation":
    case "/organization/reject-invitation":
      return typeof result?.invitation?.organizationId === "string" ? [result.invitation.organizationId] : [];
    case "/organization/cancel-invitation":
      return typeof result?.organizationId === "string" ? [result.organizationId] : [];
    // These act on the organization in the body, or else the active one, after checking the user's role in it.
    default: {
      const organizationId = body?.organizationId ?? session?.session.activeOrganizationId;
      return typeof organizationId === "string" ? [organizationId] : [];
    }
  }
}

const appUrl = (path: string) => new URL(path, env.APP_URL).toString();

/** Only organizations they own count: being a member of other teams doesn't use up the limit. */
async function hasReachedOrganizationLimit(userId: string) {
  const owned = await db.$count(schema.member, and(eq(schema.member.userId, userId), eq(schema.member.role, "owner")));
  return owned >= FREE_ORGANIZATION_LIMIT;
}

/**
 * How many more people can be invited by email: the free member limit, less the members. Better Auth refuses an
 * invitation when the organization already has this many pending (unexpired) ones, so members and pending invitations
 * together stay within the limit. Without this, everyone could be invited and only the first few could join.
 */
async function invitationsLeft(organizationId: string) {
  const members = await db.$count(schema.member, eq(schema.member.organizationId, organizationId));
  return Math.max(0, FREE_MEMBER_LIMIT - members);
}

/** Organizations would be left without an owner, so owners must delete or hand them over first. */
async function assertOwnsNoOrganizations(userId: string) {
  const owned = await db
    .select({ name: schema.organization.name })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.member.organizationId, schema.organization.id))
    .where(and(eq(schema.member.userId, userId), eq(schema.member.role, "owner")));
  if (owned.length > 0) {
    throw new APIError("BAD_REQUEST", {
      // The web app shows this error's message as is.
      code: "OWNS_ORGANIZATIONS",
      message: `Előbb töröld vagy add át a projektjeidet: ${owned.map((o) => o.name).join(", ")}`,
    });
  }
}

/** The slug is part of the organization's URLs, and Better Auth itself accepts any text. */
function assertValidSlug(slug: unknown) {
  if (orgSlugSchema.safeParse(slug).success) return;
  throw new APIError("BAD_REQUEST", { code: "INVALID_ORGANIZATION_SLUG", message: "Invalid organization slug" });
}

/**
 * New GitHub users take their GitHub login as username when it's valid and free.
 * Otherwise it stays empty and the account-setup page asks for one.
 */
async function usernameFromGitHub(login: string): Promise<{ username: string; displayUsername: string } | {}> {
  if (!usernameSchema.safeParse(login).success) return {};
  const normalized = login.toLowerCase();
  const [taken] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.username, normalized))
    .limit(1);
  return taken ? {} : { username: normalized, displayUsername: login };
}

const github =
  env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
    ? {
        github: {
          clientId: env.GITHUB_CLIENT_ID,
          clientSecret: env.GITHUB_CLIENT_SECRET,
          // Only applied when the user is created (sign-ins don't overwrite profile edits).
          mapProfileToUser: async (profile: { login: string }) => usernameFromGitHub(profile.login),
        },
      }
    : undefined;

if (!github) console.warn("[auth] GITHUB_CLIENT_ID/SECRET not set: GitHub sign-in is disabled.");

export const auth = betterAuth({
  appName: "PlanitApp",
  // The API is on the same origin as the web app (Vite proxies it in dev; in production the API serves the web app),
  // so cookies are first-party and OAuth callbacks land on `${APP_URL}/api/auth/callback/*`.
  baseURL: env.APP_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],

  database: drizzleAdapter(db, { provider: "pg", schema }),

  // Also where the IP addresses stored with sessions come from.
  advanced: { ipAddress: ipAddressOptions },

  // Per client address (lib/client-ip.ts). In memory: one API process.
  // Its built-in rules already cover sign-in, sign-up and password reset; these add the other endpoints that
  // send emails, so nobody can use us to flood an inbox or hurt our sending domain's reputation.
  rateLimit: {
    enabled: isProd,
    window: 10,
    max: 100,
    customRules: {
      "/organization/invite-member": { window: 600, max: 20 },
      "/change-email": { window: 600, max: 5 },
      "/delete-user": { window: 600, max: 5 },
      "/organization/create": { window: 600, max: 10 },
    },
  },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      sendEmailInBackground(emails.resetPassword({ to: user.email, name: user.name, url }));
    },
    onPasswordReset: async ({ user }) => {
      sendEmailInBackground(
        emails.passwordChanged({ to: user.email, name: user.name, supportUrl: appUrl("/forgot-password") }),
      );
    },
    // Sign-up with an existing email returns a fake success (no account enumeration);
    // tell the real owner instead.
    onExistingUserSignUp: async ({ user }) => {
      sendEmailInBackground(
        emails.existingAccountSignUp({
          to: user.email,
          name: user.name,
          loginUrl: appUrl("/login"),
          resetUrl: appUrl("/forgot-password"),
        }),
      );
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    // Signing in unverified re-sends the link (the sign-in itself is still rejected).
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    // Also used for the second step of an email change: `user.email` is then the NEW address.
    sendVerificationEmail: async ({ user, url }) => {
      sendEmailInBackground(emails.verifyEmail({ to: user.email, name: user.name, url }));
    },
  },

  socialProviders: { ...github },

  account: {
    accountLinking: {
      enabled: true,
      // GitHub only hands out verified primary emails, so it is safe to link to an existing account.
      trustedProviders: ["github"],
    },
  },

  user: {
    changeEmail: {
      enabled: true,
      // Verified users must first approve the change from their current address.
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        sendEmailInBackground(emails.changeEmailConfirmation({ to: user.email, name: user.name, newEmail, url }));
      },
    },
    deleteUser: {
      enabled: true,
      sendDeleteAccountVerification: async ({ user, url }) => {
        sendEmailInBackground(emails.deleteAccount({ to: user.email, name: user.name, url }));
      },
      // Re-checked here in case ownership changed between the request and the email link click.
      beforeDelete: async (user) => assertOwnsNoOrganizations(user.id),
    },
  },

  plugins: [
    // Adds `username` (unique, lowercased) and `displayUsername` to users, plus sign-in by username.
    username({ minUsernameLength: USERNAME_MIN_LENGTH, maxUsernameLength: USERNAME_MAX_LENGTH }),
    organization({
      organizationLimit: (user) => hasReachedOrganizationLimit(user.id),
      // Checked when someone joins: accepting an invitation, and invite links (routes/join.ts goes through addMember).
      membershipLimit: FREE_MEMBER_LIMIT,
      invitationLimit: ({ organization }) => invitationsLeft(organization.id),
      invitationExpiresIn: 60 * 60 * 48,
      cancelPendingInvitationsOnReInvite: true,
      requireEmailVerificationOnInvitation: true,
      organizationHooks: {
        beforeCreateOrganization: async ({ organization }) => assertValidSlug(organization.slug),
        beforeUpdateOrganization: async ({ organization }) => {
          if (organization.slug !== undefined) assertValidSlug(organization.slug);
        },
      },
      sendInvitationEmail: async ({ id, email, role, organization, inviter }) => {
        sendEmailInBackground(
          emails.organizationInvitation({
            to: email,
            inviterName: inviter.user.name,
            organizationName: organization.name,
            role,
            url: appUrl(`/accept-invitation/${id}`),
          }),
        );
      },
    }),
  ],

  hooks: {
    // Fail the deletion request up front instead of sending a confirmation link that can't work.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/delete-user") return;
      const session = await getSessionFromCtx(ctx);
      if (session) await assertOwnsNoOrganizations(session.user.id);
    }),
    // Keep realtime connections in step. Done here rather than in organizationHooks, which don't cover leaving.
    after: createAuthMiddleware(async (ctx) => {
      const returned: unknown = ctx.context.returned;
      if (returned instanceof Error) return;
      if (ORGANIZATION_PATHS.has(ctx.path)) {
        for (const organizationId of await changedOrganizations(ctx.path, ctx.body, returned, await getSessionFromCtx(ctx))) {
          publish(organizationId, { type: "organization.changed" });
        }
      }
      if (REVOKING_PATHS.has(ctx.path)) await revalidateSockets();
    }),
  },

  databaseHooks: {
    session: {
      create: {
        // Start every new session in the user's oldest organization, so the app opens
        // straight into a workspace instead of an empty state.
        before: async (session) => {
          const [first] = await db
            .select({ organizationId: schema.member.organizationId })
            .from(schema.member)
            .where(eq(schema.member.userId, session.userId))
            .orderBy(asc(schema.member.createdAt))
            .limit(1);
          return { data: { ...session, activeOrganizationId: first?.organizationId ?? null } };
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
