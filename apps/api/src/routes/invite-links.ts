import { zValidator } from "@hono/zod-validator";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { and, desc, eq, isNull } from "drizzle-orm";
import { createInviteLinkSchema, type InviteLinkError } from "@planit/shared";
import { db } from "../db";
import { inviteLink, user } from "../db/schema";
import { createOrgRouter } from "../lib/hono";
import { publish } from "../realtime/hub";
import { requireOrg, type OrgVariables } from "../middleware/auth";

export function generateInviteToken() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64url");
}

/** Why a link can't be used right now, or null when it's usable. */
export function inviteLinkProblem(link: {
  revokedAt: Date | null;
  expiresAt: Date | null;
  maxUses: number | null;
  uses: number;
}): Exclude<InviteLinkError, "not_found"> | null {
  if (link.revokedAt) return "revoked";
  if (link.expiresAt && link.expiresAt <= new Date()) return "expired";
  if (link.maxUses !== null && link.uses >= link.maxUses) return "used_up";
  return null;
}

const requireManager = createMiddleware<{ Variables: OrgVariables }>(async (c, next) => {
  if (c.var.role !== "owner" && c.var.role !== "admin") {
    throw new HTTPException(403, { message: "Csak adminisztrátorok kezelhetik a meghívólinkeket" });
  }
  await next();
});

export const inviteLinkRoutes = createOrgRouter()
  .use(requireOrg, requireManager)

  .get("/", async (c) => {
    const rows = await db
      .select({
        id: inviteLink.id,
        token: inviteLink.token,
        role: inviteLink.role,
        expiresAt: inviteLink.expiresAt,
        maxUses: inviteLink.maxUses,
        uses: inviteLink.uses,
        revokedAt: inviteLink.revokedAt,
        createdAt: inviteLink.createdAt,
        createdByName: user.name,
      })
      .from(inviteLink)
      .leftJoin(user, eq(inviteLink.createdBy, user.id))
      .where(and(eq(inviteLink.organizationId, c.var.organizationId), isNull(inviteLink.revokedAt)))
      .orderBy(desc(inviteLink.createdAt));

    return c.json({ links: rows.map((link) => ({ ...link, problem: inviteLinkProblem(link) })) });
  })

  .post("/", zValidator("json", createInviteLinkSchema), async (c) => {
    const input = c.req.valid("json");
    // A leaked admin link hands out admin rights, so only owners may create one.
    if (input.role === "admin" && c.var.role !== "owner") {
      throw new HTTPException(403, { message: "Adminisztrátori meghívólinket csak a tulajdonos hozhat létre" });
    }

    const [link] = await db
      .insert(inviteLink)
      .values({
        organizationId: c.var.organizationId,
        token: generateInviteToken(),
        role: input.role,
        createdBy: c.var.user.id,
        maxUses: input.maxUses,
        expiresAt: input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86_400_000) : null,
      })
      .returning();

    publish(c.var.organizationId, { type: "invite-links.changed" });
    return c.json({ link: link! }, 201);
  })

  .delete("/:id", async (c) => {
    const [revoked] = await db
      .update(inviteLink)
      .set({ revokedAt: new Date() })
      .where(and(eq(inviteLink.id, c.req.param("id")), eq(inviteLink.organizationId, c.var.organizationId)))
      .returning({ id: inviteLink.id });
    if (!revoked) throw new HTTPException(404, { message: "A meghívólink nem található" });
    publish(c.var.organizationId, { type: "invite-links.changed" });
    return c.json({ ok: true });
  });
