import { afterAll, beforeAll, expect, test } from "bun:test";
import { Client, createUser, sql, stop } from "./setup";

const { deleteExpired } = await import("../src/lib/cleanup");

let anna: Client;
let annaId: string;

beforeAll(async () => {
  anna = await createUser("anna");
  [{ id: annaId }] = await sql`select id from "user" where email = 'anna@example.com'`;
});

afterAll(stop);

const hour = 60 * 60 * 1000;
const at = (offset: number) => new Date(Date.now() + offset);

async function addSession(id: string, expiresAt: Date) {
  await sql`insert into session (id, token, expires_at, created_at, updated_at, ip_address, user_agent, user_id)
            values (${id}, ${`token-${id}`}, ${expiresAt}, now(), now(), '203.0.113.7', 'test', ${annaId})`;
}

async function addVerification(id: string, expiresAt: Date) {
  await sql`insert into verification (id, identifier, value, expires_at, created_at, updated_at)
            values (${id}, ${`id-${id}`}, 'secret', ${expiresAt}, now(), now())`;
}

const exists = async (table: "session" | "verification", id: string) =>
  (await sql`select 1 from ${sql(table)} where id = ${id}`).length > 0;

test("expired sessions and verification links are deleted, the rest stay", async () => {
  await addSession("expired-session", at(-hour));
  await addSession("valid-session", at(hour));
  await addVerification("expired-link", at(-hour));
  await addVerification("valid-link", at(hour));

  const deleted = await deleteExpired();
  expect(deleted.sessions).toBeGreaterThanOrEqual(1);
  expect(deleted.verifications).toBeGreaterThanOrEqual(1);

  expect(await exists("session", "expired-session")).toBe(false);
  expect(await exists("verification", "expired-link")).toBe(false);
  expect(await exists("session", "valid-session")).toBe(true);
  expect(await exists("verification", "valid-link")).toBe(true);
});

test("a signed-in user stays signed in", async () => {
  await deleteExpired();
  expect((await anna.request("GET", "/api/me")).status).toBe(200);
});

test("a second run finds nothing to delete", async () => {
  await deleteExpired();
  expect(await deleteExpired()).toEqual({ sessions: 0, verifications: 0 });
});
