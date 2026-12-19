import { afterAll, beforeAll, expect, test } from "bun:test";
import { AVATAR_MAX_BYTES, type RealtimeEvent } from "@planit/shared";
import { Client, createUser, stop } from "./setup";

let anna: Client;
let outsider: Client;
let project: string;
let ownProject: string;

const createProject = async (owner: Client, slug: string): Promise<string> =>
  (await owner.request("POST", "/api/auth/organization/create", { body: { name: slug, slug } })).json.id;

/** What arrives on the socket within a moment. */
async function eventsDuring(ws: WebSocket, action: () => Promise<unknown>): Promise<RealtimeEvent[]> {
  const events: RealtimeEvent[] = [];
  ws.onmessage = (e) => events.push(JSON.parse(e.data));
  await action();
  await Bun.sleep(100);
  return events;
}

beforeAll(async () => {
  anna = await createUser("anna");
  outsider = await createUser("outsider");
  project = await createProject(anna, "annas-project");
  ownProject = await createProject(outsider, "outsiders-project");
});

afterAll(stop);

test("auth actions can't send events to an organization named only in the body", async () => {
  const ws = (await anna.connect(project))!;
  const spoofed = await eventsDuring(ws, () =>
    outsider.request("POST", "/api/auth/update-user", { body: { name: "outsider2", organizationId: project } }),
  );
  expect(spoofed).toEqual([]);

  // The outsider's own organization still hears about it.
  const own = (await outsider.connect(ownProject))!;
  const renamed = await eventsDuring(own, () => outsider.request("POST", "/api/auth/update-user", { body: { name: "outsider3" } }));
  expect(renamed).toContainEqual({ type: "organization.changed" });

  // So does every organization of someone who renames themselves, not only the active one.
  const second = await createProject(anna, "annas-second");
  const other = (await anna.connect(second))!;
  const both = await Promise.all([
    eventsDuring(ws, async () => {}),
    eventsDuring(other, () => anna.request("POST", "/api/auth/update-user", { body: { name: "Anna" } })),
  ]);
  expect(both[0]).toContainEqual({ type: "organization.changed" });
  expect(both[1]).toContainEqual({ type: "organization.changed" });
  for (const socket of [ws, own, other]) socket.close();
});

test("oversized avatars are refused before they're read", async () => {
  const res = await anna.raw("POST", "/api/me/avatar", new Uint8Array(AVATAR_MAX_BYTES * 2), "multipart/form-data; boundary=x");
  expect(res.status).toBe(413);
});

test("nothing over 1 MB gets in", async () => {
  const res = await anna.raw("POST", "/api/issues", new Uint8Array(2 * 1024 * 1024), "application/json");
  expect(res.status).toBe(413);
});
