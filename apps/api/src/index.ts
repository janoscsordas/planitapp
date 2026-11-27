import { Hono } from "hono";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import { APIError } from "better-auth/api";
import { auth } from "./auth";
import { env } from "./env";
import { client } from "./db";
import { sessionMiddleware, type AuthVariables } from "./middleware/auth";
import { meRoutes } from "./routes/me";
import { uploadRoutes } from "./routes/uploads";
import { inviteLinkRoutes } from "./routes/invite-links";
import { joinRoutes } from "./routes/join";

const app = new Hono<{ Variables: AuthVariables }>().basePath("/api");

app.use(logger());
app.use(secureHeaders({ crossOriginResourcePolicy: "same-origin" }));

// Better Auth owns everything under /api/auth/*
app.on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw));

app.get("/health", async (c) => {
  await client`select 1`;
  return c.json({ ok: true });
});

app.route("/uploads", uploadRoutes);

app.use(sessionMiddleware);

// Everything chained here is part of the typed RPC client (`AppType`) used by the web app.
const routes = app
  .route("/me", meRoutes)
  .route("/invite-links", inviteLinkRoutes)
  .route("/join", joinRoutes);

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  if (err instanceof APIError) return c.json({ error: err.message, code: err.body?.code }, err.statusCode as 400);
  console.error(err);
  return c.json({ error: "Internal server error" }, 500);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

export type AppType = typeof routes;

const server = Bun.serve({ port: env.PORT, fetch: app.fetch });
console.log(`API listening on http://localhost:${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.stop();
    await client.close();
    process.exit(0);
  });
}
