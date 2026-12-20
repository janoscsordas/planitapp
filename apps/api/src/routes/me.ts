import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { asc, count, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { AVATAR_MAX_BYTES } from "@planit/shared";
import { auth } from "../auth";
import { db } from "../db";
import { member, organization } from "../db/schema";
import { createRouter } from "../lib/hono";
import { sniffImageType, storage } from "../lib/storage";
import { rateLimit } from "../lib/rate-limit";
import { requireAuth } from "../middleware/auth";

export const meRoutes = createRouter()
  .use(requireAuth)
  .get("/", (c) => c.json({ user: c.var.user! }))

  /** The user's organizations. Unlike Better Auth's own list, it includes their role and the number of members. */
  .get("/organizations", async (c) => {
    const everyone = alias(member, "everyone");
    const organizations = await db
      .select({ id: organization.id, name: organization.name, slug: organization.slug, role: member.role, memberCount: count(everyone.id) })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .innerJoin(everyone, eq(everyone.organizationId, organization.id))
      .where(eq(member.userId, c.var.user!.id))
      .groupBy(organization.id, member.role)
      .orderBy(asc(organization.name));
    return c.json({ organizations });
  })

  .post(
    "/avatar",
    // Each upload writes a file to disk.
    rateLimit({ window: 600, max: 10 }),
    // Before the form is read into memory. The rest is room for the multipart framing.
    bodyLimit({
      maxSize: AVATAR_MAX_BYTES + 16 * 1024,
      onError: () => {
        throw new HTTPException(413, { message: "A kép túl nagy" });
      },
    }),
    async (c) => {
      const user = c.var.user!;
      const body = await c.req.parseBody();
      const file = body.file;
      if (!(file instanceof File)) throw new HTTPException(400, { message: "Hiányzik a fájl" });
      if (file.size > AVATAR_MAX_BYTES) throw new HTTPException(413, { message: "A kép túl nagy" });

      const bytes = new Uint8Array(await file.arrayBuffer());
      const ext = sniffImageType(bytes);
      if (!ext) throw new HTTPException(415, { message: "PNG, JPEG vagy WebP képet tölts fel" });

      const image = await storage.put(`avatars/${user.id}-${crypto.randomUUID()}.${ext}`, bytes);
      await auth.api.updateUser({ headers: c.req.raw.headers, body: { image } });

      const previous = storage.keyFromUrl(user.image);
      if (previous) await storage.delete(previous);

      return c.json({ image });
    },
  )

  .delete("/avatar", async (c) => {
    const user = c.var.user!;
    await auth.api.updateUser({ headers: c.req.raw.headers, body: { image: null } });
    const previous = storage.keyFromUrl(user.image);
    if (previous) await storage.delete(previous);
    return c.json({ image: null });
  });
