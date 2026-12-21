import { and, count, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { APIError } from "better-auth/api";
import { FREE_MEMBER_LIMIT, INVITE_LINK_ERRORS, type InviteLinkError } from "@planit/shared";
import { auth } from "../auth";
import { db } from "../db";
import { inviteLink, member, organization } from "../db/schema";
import { createRouter } from "../lib/hono";
import { publish } from "../realtime/hub";
import { requireAuth } from "../middleware/auth";
import { inviteLinkProblem } from "./invite-links";

async function findLink(token: string) {
  const [row] = await db
    .select({
      link: inviteLink,
      organization: { id: organization.id, name: organization.name, slug: organization.slug, logo: organization.logo },
    })
    .from(inviteLink)
    .innerJoin(organization, eq(inviteLink.organizationId, organization.id))
    .where(eq(inviteLink.token, token))
    .limit(1);
  return row ?? null;
}

async function isMember(organizationId: string, userId: string) {
  const [row] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  return !!row;
}

const failure = (code: InviteLinkError) => ({ error: INVITE_LINK_ERRORS[code], code });

/** Joining through a shareable invite link. Signed-in users only. */
export const joinRoutes = createRouter()
  .use(requireAuth)

  .get("/:token", async (c) => {
    const found = await findLink(c.req.param("token"));
    if (!found) return c.json(failure("not_found"), 404);

    const problem = inviteLinkProblem(found.link);
    if (problem) return c.json(failure(problem), 410);

    const [members] = await db
      .select({ value: count() })
      .from(member)
      .where(eq(member.organizationId, found.organization.id));

    const memberCount = members?.value ?? 0;
    return c.json(
      {
        organization: found.organization,
        role: found.link.role,
        memberCount,
        /** Joining would be refused (FREE_MEMBER_LIMIT), so the page can say so before anyone tries. */
        full: memberCount >= FREE_MEMBER_LIMIT,
        alreadyMember: await isMember(found.organization.id, c.var.user!.id),
      },
      200,
    );
  })

  .post("/:token", async (c) => {
    const userId = c.var.user!.id;
    const found = await findLink(c.req.param("token"));
    if (!found) return c.json(failure("not_found"), 404);
    const { link } = found;

    if (await isMember(link.organizationId, userId)) {
      return c.json({ organizationId: link.organizationId, alreadyMember: true }, 200);
    }

    // Atomically claim one use, so concurrent joins can't exceed maxUses.
    const [claimed] = await db
      .update(inviteLink)
      .set({ uses: sql`${inviteLink.uses} + 1` })
      .where(
        and(
          eq(inviteLink.id, link.id),
          isNull(inviteLink.revokedAt),
          or(isNull(inviteLink.expiresAt), gt(inviteLink.expiresAt, new Date())),
          or(isNull(inviteLink.maxUses), lt(inviteLink.uses, inviteLink.maxUses)),
        ),
      )
      .returning({ id: inviteLink.id });
    if (!claimed) return c.json(failure(inviteLinkProblem(link) ?? "used_up"), 410);

    try {
      // Goes through Better Auth so membership limits and organization hooks apply.
      await auth.api.addMember({ body: { userId, role: link.role as "admin" | "member", organizationId: link.organizationId } });
    } catch (err) {
      await db
        .update(inviteLink)
        .set({ uses: sql`${inviteLink.uses} - 1` })
        .where(eq(inviteLink.id, link.id));
      if (err instanceof APIError && err.body?.code === "USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION") {
        return c.json({ organizationId: link.organizationId, alreadyMember: true }, 200);
      }
      throw err;
    }

    publish(link.organizationId, { type: "organization.changed" });
    publish(link.organizationId, { type: "invite-links.changed" }); // its use count
    return c.json({ organizationId: link.organizationId, alreadyMember: false }, 200);
  });
