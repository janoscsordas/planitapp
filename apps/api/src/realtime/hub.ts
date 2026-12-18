import { and, eq, gt, inArray } from "drizzle-orm";
import { REALTIME_REVOKED, type RealtimeEvent } from "@planit/shared";
import { db } from "../db";
import { member, session } from "../db/schema";

/*
 * Realtime broadcasting over Bun's built-in pub/sub, one topic per organization and one per member of it.
 * In-memory: with more than one API process, publish() would also have to go through
 * something shared (Redis, Postgres LISTEN/NOTIFY).
 */

export interface SocketData {
  sessionId: string;
  organizationId: string;
  memberId: string;
}
type Socket = Bun.ServerWebSocket<SocketData>;

const REVALIDATE_INTERVAL_MS = 60_000;

const sockets = new Set<Socket>();
let server: Bun.Server<SocketData> | undefined;

const topic = (organizationId: string) => `org:${organizationId}`;
const memberTopic = (memberId: string) => `member:${memberId}`;

export const websocket: Bun.WebSocketHandler<SocketData> = {
  maxPayloadLength: 1024, // clients have nothing to say
  idleTimeout: 60, // seconds; Bun pings idle clients, so only dead connections hit this
  open(ws) {
    sockets.add(ws);
    ws.subscribe(topic(ws.data.organizationId));
    ws.subscribe(memberTopic(ws.data.memberId));
  },
  message() {},
  close(ws) {
    sockets.delete(ws);
  },
};

export function startRealtime(instance: Bun.Server<SocketData>) {
  server = instance;
  setInterval(revalidateSockets, REVALIDATE_INTERVAL_MS).unref();
}

/** Open sockets would otherwise keep a graceful shutdown waiting. Clients reconnect on their own. */
export function closeAllSockets() {
  for (const ws of sockets) ws.close(1001, "Server shutting down");
}

/** Tell everyone in the organization. Call it after the change is committed. */
export function publish(organizationId: string, event: RealtimeEvent) {
  server?.publish(topic(organizationId), JSON.stringify(event));
}

/** Tell one member only, in all their tabs. */
export function publishTo(memberId: string, event: RealtimeEvent) {
  server?.publish(memberTopic(memberId), JSON.stringify(event));
}

/**
 * Disconnects sockets whose session ended or whose user is no longer in the organization.
 * Runs after every auth action that can cause that, and periodically for everything else (e.g. expiry).
 */
export async function revalidateSockets() {
  const open = [...sockets];
  if (open.length === 0) return;
  try {
    const rows = await db
      .select({ sessionId: session.id, organizationId: member.organizationId })
      .from(session)
      .innerJoin(member, eq(member.userId, session.userId))
      .where(and(inArray(session.id, [...new Set(open.map((ws) => ws.data.sessionId))]), gt(session.expiresAt, new Date())));
    const allowed = new Set(rows.map((r) => `${r.sessionId}:${r.organizationId}`));
    for (const ws of open) {
      if (!allowed.has(`${ws.data.sessionId}:${ws.data.organizationId}`)) ws.close(REALTIME_REVOKED, "Access revoked");
    }
  } catch (err) {
    console.error("[realtime] revalidation failed", err);
  }
}
