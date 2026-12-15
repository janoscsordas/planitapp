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
  memberId: string;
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
  if (!c.get("user")) throw new HTTPException(401, { message: "Ehhez be kell jelentkezned" });
  await next();
});

/**
 * 401/403 unless signed in AND a member of the organization: the one named in the
 * `X-Organization-Id` header, or else the session's active one.
 * Every tenant-scoped route should use this and filter queries by `c.get("organizationId")`.
 */
export const requireOrg = createMiddleware<{ Variables: OrgVariables }>(async (c, next) => {
  const user = c.get("user");
  const session = c.get("session");
  if (!user || !session) throw new HTTPException(401, { message: "Ehhez be kell jelentkezned" });

  // The active organization is shared by all tabs of a session, so clients can name the one they mean.
  // Safe to take from the request: membership is checked below either way.
  const organizationId = c.req.header("x-organization-id") ?? session.activeOrganizationId;
  if (!organizationId) throw new HTTPException(403, { message: "Nincs kiválasztott projekt" });

  const [membership] = await db
    .select({ id: member.id, role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, user.id)))
    .limit(1);
  if (!membership) throw new HTTPException(403, { message: "Nem vagy tagja ennek a projektnek" });

  c.set("organizationId", organizationId);
  c.set("memberId", membership.id);
  c.set("role", membership.role as OrgRole);
  await next();
});
