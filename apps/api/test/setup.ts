import { tmpdir } from "node:os";
import { SQL } from "bun";
import type { SocketData } from "../src/realtime/hub";

/*
 * Starts the real API on a random port with an empty database. Import this before anything from src/,
 * and only import types from there: src/env.ts reads the environment as soon as it's loaded.
 */

const TEST_DB = "planit_test"; // dropped and recreated on every run

// Deliberately not DATABASE_URL, which Bun loads from .env and could be anything. The default is docker-compose.yml's.
const serverUrl = process.env.TEST_DATABASE_URL ?? "postgres://planit:planit@localhost:5432/planit";
const testUrl = new URL(serverUrl);
testUrl.pathname = `/${TEST_DB}`;

async function recreateDatabase({ create }: { create: boolean }) {
  const admin = new SQL(serverUrl, { max: 1 });
  try {
    await admin.unsafe(`drop database if exists ${TEST_DB} with (force)`);
    if (create) await admin.unsafe(`create database ${TEST_DB}`);
  } finally {
    await admin.close();
  }
}

const ORIGIN = "http://localhost:5173";

// Everything in src/env.ts, so nothing comes from .env: no real emails, no real database.
Object.assign(process.env, {
  NODE_ENV: "development",
  PORT: "0",
  APP_URL: ORIGIN,
  DATABASE_URL: testUrl.href,
  BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only-for-tests",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  RESEND_API_KEY: "",
  UPLOADS_DIR: `${tmpdir()}/planit-test-uploads`,
  // A bucket only when one is given for the tests (TEST_S3_*), e.g. a local MinIO; otherwise UPLOADS_DIR.
  S3_ENDPOINT: process.env.TEST_S3_ENDPOINT ?? "",
  S3_BUCKET: process.env.TEST_S3_BUCKET ?? "",
  S3_ACCESS_KEY_ID: process.env.TEST_S3_ACCESS_KEY_ID ?? "",
  S3_SECRET_ACCESS_KEY: process.env.TEST_S3_SECRET_ACCESS_KEY ?? "",
});

// The request log and the emails would bury the results. Errors still show.
console.log = console.info = console.warn = () => {};

await recreateDatabase({ create: true });
const { client, db } = await import("../src/db");
const { migrate } = await import("drizzle-orm/bun-sql/migrator");
await migrate(db, { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
const { routes, server } = await import("../src/index");

export { client as sql };
/** Where the API under test listens, for requests that need the raw response. */
export const apiUrl = (server as Bun.Server<SocketData>).url;

export async function stop() {
  await (server as Bun.Server<SocketData>).stop(true);
  await client.close();
  await recreateDatabase({ create: false });
}

/** Every route as [method, path], without middleware. */
export const registeredRoutes = [
  ...new Map(routes.routes.filter((r) => r.method !== "ALL").map((r) => [`${r.method} ${r.path}`, [r.method, r.path] as const])).values(),
];

export interface Reply {
  status: number;
  text: string;
  json: any; // tests look at all kinds of responses
}

/** Someone using the API: `cookie` is empty when signed out. */
export class Client {
  constructor(readonly cookie = "") {}

  /** `org` is sent as the X-Organization-Id header. */
  async request(method: string, path: string, { body, org }: { body?: unknown; org?: string } = {}): Promise<Reply> {
    const headers: Record<string, string> = { origin: ORIGIN, cookie: this.cookie };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (org) headers["x-organization-id"] = org;
    const res = await fetch(new URL(path, server.url), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, text, json };
  }

  /** Sends `body` as it is. Only the status matters to the tests that use it. */
  async raw(method: string, path: string, body: Uint8Array, contentType: string): Promise<{ status: number }> {
    const res = await fetch(new URL(path, server.url), {
      method,
      headers: { origin: ORIGIN, cookie: this.cookie, "content-type": contentType },
      body,
    }).catch(() => null);
    return { status: res?.status ?? -1 }; // -1: the connection broke instead of getting an answer
  }

    /** Opens the realtime connection. Null when it's refused. */
  connect(org: string, origin = ORIGIN): Promise<WebSocket | null> {
    const url = new URL(`/api/ws?organizationId=${org}`, server.url);
    url.protocol = "ws:";
    const ws = new WebSocket(url, { headers: { cookie: this.cookie, origin } });
    return new Promise((resolve) => {
      ws.onopen = () => resolve(ws);
      ws.onerror = () => resolve(null);
    });
  }
}

/** Signs up, skips the verification email and signs in. */
export async function createUser(name: string): Promise<Client> {
  const credentials = { email: `${name}@example.com`, password: "correct horse battery" };
  await new Client().request("POST", "/api/auth/sign-up/email", { body: { ...credentials, name } });
  await client`update "user" set email_verified = true where email = ${credentials.email}`;
  const res = await fetch(new URL("/api/auth/sign-in/email", server.url), {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify(credentials),
  });
  if (!res.ok) throw new Error(`Couldn't sign in as ${name}: ${await res.text()}`);
  return new Client(res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "));
}
