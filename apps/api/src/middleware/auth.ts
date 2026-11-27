import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { and, eq } from "drizzle-orm";
import type { OrgRole } from "@planit/shared";
import { auth, type Session } from "../auth";
import { db } from "../db";
import { member } from "../db/schema";

export type AuthVariables = {
  user: Session["user"] | null;
  session: Session["session"] | null;
};

export type OrgVariables = {
  user: Session["user"];
  session: Session["session"];
  organizationId: string;
  role: OrgRole;
};

/** Resolves the session (if any) for every request. */
export const sessionMiddleware = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const result = await auth.api.getSession({ headers: c.req.raw.headers });
  c.set("user", result?.user ?? null);
  c.set("session", result?.session ?? null);
  await next();
});

/** 401 unless signed in. */
export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  if (!c.get("user")) throw new HTTPException(401, { message: "Unauthorized" });
  await next();
});

/**
 * 401/403 unless signed in AND a member of the session's active organization.
 * Every tenant-scoped route should use this and filter queries by `c.get("organizationId")`.
 */
export const requireOrg = createMiddleware<{ Variables: OrgVariables }>(async (c, next) => {
  const user = c.get("user");
  const session = c.get("session");
  if (!user || !session) throw new HTTPException(401, { message: "Unauthorized" });

  const organizationId = session.activeOrganizationId;
  if (!organizationId) throw new HTTPException(403, { message: "No active organization" });

  const [membership] = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, user.id)))
    .limit(1);
  if (!membership) throw new HTTPException(403, { message: "Not a member of this organization" });

  c.set("organizationId", organizationId);
  c.set("role", membership.role as OrgRole);
  await next();
});
