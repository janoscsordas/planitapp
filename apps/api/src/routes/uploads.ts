import { Hono } from "hono";

import { storage } from "../lib/storage";

/** Public, immutable files (each upload gets a new name), from disk or the bucket (lib/storage.ts). */
export const uploadRoutes = new Hono().get("/:namespace/:name", async (c) => {
  const file = await storage.get(`${c.req.param("namespace")}/${c.req.param("name")}`);
  if (!file) return c.json({ error: "Nem található" }, 404);
  return new Response(file, {
    headers: {
      "Content-Type": file.type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
