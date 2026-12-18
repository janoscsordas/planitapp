import { and, eq } from "drizzle-orm";
import { auth } from "../auth";
import { db } from "../db";
import { member } from "../db/schema";
import { env } from "../env";
import type { SocketData } from "./hub";

const appOrigin = new URL(env.APP_URL).origin;

/** GET /api/ws?organizationId=… Returns undefined once the connection has become a WebSocket. */
export async function upgradeToWebSocket(req: Request, server: Bun.Server<SocketData>): Promise<Response | undefined> {
  // Browsers send cookies with cross-site WebSocket requests and CORS doesn't apply, so check the origin ourselves.
  if (req.headers.get("origin") !== appOrigin) return new Response("Forbidden", { status: 403 });

  const result = await auth.api.getSession({ headers: req.headers });
  if (!result) return new Response("Unauthorized", { status: 401 });

  const organizationId = new URL(req.url).searchParams.get("organizationId") ?? "";
  const [membership] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, result.user.id)))
    .limit(1);
  if (!membership) return new Response("Forbidden", { status: 403 });

  if (server.upgrade(req, { data: { sessionId: result.session.id, organizationId, memberId: membership.id } })) return undefined;
  return new Response("Expected a WebSocket request", { status: 426 });
}
