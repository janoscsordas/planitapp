import { Hono } from "hono";
import { compress } from "hono/compress";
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
import { messageRoutes } from "./routes/messages";
import { notificationRoutes } from "./routes/notifications";
import { taskRoutes } from "./routes/tasks";
import { issueRoutes } from "./routes/issues";
import { startCleanup } from "./lib/cleanup";
import { storage } from "./lib/storage";
import { isWrite, rateLimit } from "./lib/rate-limit";
import { closeAllSockets, startRealtime, websocket, type SocketData } from "./realtime/hub";
import { upgradeToWebSocket } from "./realtime/upgrade";
import { createWebHandler } from "./web";

const app = new Hono<{ Variables: AuthVariables }>().basePath("/api");

app.use(logger());
// Lists of tasks and messages are repetitive JSON that shrinks to a fraction. A proxy in front can still do it
// instead: responses that are already compressed are left alone.
app.use(compress());
app.use(secureHeaders({ crossOriginResourcePolicy: "same-origin" }));

// Better Auth owns everything under /api/auth/*
app.on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw));

app.get("/health", async (c) => {
  await client`select 1`;
  return c.json({ ok: true });
});

app.route("/uploads", uploadRoutes);

app.use(sessionMiddleware);

// Per signed-in user (or per address). Far above what a person clicking around does, low enough that a script can't
// flood a project's chat or the database. Only in production, like Better Auth's own limits.
app.use(rateLimit({ window: 60, max: 600 }));
app.use(rateLimit({ window: 60, max: 120 }, { only: isWrite }));

// Everything chained here is part of the typed RPC client (`AppType`) used by the web app.
export const routes = app
  .route("/me", meRoutes)
  .route("/invite-links", inviteLinkRoutes)
  .route("/join", joinRoutes)
  .route("/tasks", taskRoutes)
  .route("/issues", issueRoutes)
  .route("/messages", messageRoutes)
  .route("/notifications", notificationRoutes);

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  if (err instanceof APIError) {
    // Better Auth's messages are English; the web app translates `code`.
    return c.json({ error: "A művelet nem sikerült", code: err.body?.code }, err.statusCode as 400);
  }
  console.error(err);
  return c.json({ error: "Szerverhiba történt. Próbáld újra később." }, 500);
});

app.notFound((c) => c.json({ error: "Nem található" }, 404));

export type AppType = typeof routes;

/** Nothing the app sends comes close: the biggest is an avatar (AVATAR_MAX_BYTES). Larger requests are refused unread. */
const MAX_REQUEST_BYTES = 1024 * 1024;

const serveWeb = env.WEB_DIR ? createWebHandler(env.WEB_DIR) : null;

export const server = Bun.serve<SocketData>({
  port: env.PORT,
  maxRequestBodySize: MAX_REQUEST_BYTES,
  fetch: (req, server) => {
    const { pathname } = new URL(req.url);
    // Upgrades bypass Hono: its middleware would try to add headers to a response that doesn't exist.
    if (pathname === "/api/ws") return upgradeToWebSocket(req, server);
    if (serveWeb && pathname !== "/api" && !pathname.startsWith("/api/")) return serveWeb(req);
    return app.fetch(req);
  },
  websocket,
});
startRealtime(server);
startCleanup();
console.log(`API listening on http://localhost:${server.port}`);
console.log(`Uploads are stored in ${storage.kind}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    closeAllSockets();
    await server.stop();
    await client.close();
    process.exit(0);
  });
}
