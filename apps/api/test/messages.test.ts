import { afterAll, beforeAll, expect, test } from "bun:test";
import { MESSAGES_PAGE_SIZE, mentionToken, type Message, type RealtimeEvent } from "@planit/shared";
import { Client, createUser, sql, stop } from "./setup";

/** The chat room. Anna owns the project, Mark joined it later, the outsider has one of their own. */

let anna: Client;
let mark: Client;
let outsider: Client;
let project: string;
let ownProject: string; // the outsider's
let outsidersTask: string;
let ids: { anna: string; mark: string; outsider: string };

const createProject = async (owner: Client, slug: string): Promise<string> =>
  (await owner.request("POST", "/api/auth/organization/create", { body: { name: slug, slug } })).json.id;
const send = (user: Client, body: string, { id = crypto.randomUUID() as string, org = project } = {}) =>
  user.request("POST", "/api/messages", { org, body: { id, body } });
const list = async (user: Client, query = "") => (await user.request("GET", `/api/messages${query}`, { org: project })).json as { messages: Message[]; next: number | null };
const unread = async (user: Client) => (await user.request("GET", "/api/messages/unread", { org: project })).json.unread;

beforeAll(async () => {
  anna = await createUser("anna");
  mark = await createUser("mark");
  outsider = await createUser("outsider");
  const users = await sql`select id, name from "user"`;
  ids = Object.fromEntries(users.map((u: { id: string; name: string }) => [u.name, u.id])) as typeof ids;
  project = await createProject(anna, "annas-project");
  ownProject = await createProject(outsider, "outsiders-project");
  outsidersTask = (await outsider.request("POST", "/api/tasks", { org: ownProject, body: { title: "Titkos feladat" } })).json.task.id;

  await send(anna, "Mark előtt");
  const link = (await anna.request("POST", "/api/invite-links", { org: project, body: { role: "member", expiresInDays: 7, maxUses: null } })).json.link;
  expect((await mark.request("POST", `/api/join/${link.token}`)).status).toBe(200);
});

afterAll(stop);

test("messages arrive live, once, and with their mentions", async () => {
  const task = (await anna.request("POST", "/api/tasks", { org: project, body: { title: "Hírlevél" } })).json.task;
  const ws = (await mark.connect(project))!;
  const events: RealtimeEvent[] = [];
  ws.onmessage = (e) => events.push(JSON.parse(e.data));

  const id = crypto.randomUUID();
  const body = `${mentionToken({ type: "user", id: ids.mark })} nézd meg: ${mentionToken({ type: "task", id: task.id })}`;
  const first = await send(anna, body, { id });
  const again = await send(anna, body, { id });
  expect([first.status, again.status]).toEqual([201, 200]);
  expect(again.json).toEqual(first.json);
  expect(first.json.message).toMatchObject({
    author: { id: ids.anna, name: "anna" },
    mentions: [
      { type: "user", id: ids.mark, label: "mark" },
      { type: "task", id: task.id, label: "Hírlevél" },
    ],
  });
  expect((await list(mark)).messages.at(-1)).toEqual(first.json.message);

  await Bun.sleep(50);
  expect(events.filter((e) => e.type === "message.created")).toEqual([{ type: "message.created", message: first.json.message }]);
  ws.close();

  // A mention outlives its task, even through an edit.
  await anna.request("DELETE", `/api/tasks/${task.id}`, { org: project });
  const edited = await anna.request("PATCH", `/api/messages/${id}`, { org: project, body: { body: `${body}!` } });
  expect(edited.json.message.mentions).toHaveLength(2);
  expect(edited.json.message.editedAt).not.toBeNull();
});

test("mentions don't reveal people or tasks of other projects", async () => {
  const body = mentionToken({ type: "user", id: ids.outsider }) + mentionToken({ type: "task", id: outsidersTask });
  const { status, json, text } = await send(anna, body);
  expect(status).toBe(201);
  expect(json.message.mentions).toEqual([]);
  expect(text).not.toContain("Titkos feladat");
});

test("people can only edit their own messages, and admins can delete any", async () => {
  const annas = (await send(anna, "Annáé")).json.message.id;
  const marks = (await send(mark, "Marké")).json.message.id;
  const edit = (user: Client, id: string, org = project) => user.request("PATCH", `/api/messages/${id}`, { org, body: { body: "x" } });
  const remove = (user: Client, id: string, org = project) => user.request("DELETE", `/api/messages/${id}`, { org });

  expect((await edit(mark, annas)).status).toBe(403);
  expect((await edit(anna, marks)).status).toBe(403);
  expect((await remove(mark, annas)).status).toBe(403);
  expect((await edit(outsider, annas, ownProject)).status).toBe(404);
  expect((await remove(outsider, annas, ownProject)).status).toBe(404);
  // Nor can the id of somebody else's message be used to read it.
  const reused = await send(outsider, "x", { id: annas, org: ownProject });
  expect(reused.status).toBe(409);
  expect(reused.text).not.toContain("Annáé");

  expect((await edit(mark, marks)).status).toBe(200);
  expect((await remove(anna, marks)).status).toBe(200);
  expect((await list(anna)).messages.map((m) => m.id)).not.toContain(marks);
  expect((await remove(anna, annas)).status).toBe(200);
});

test("only counts what others said since joining and since last reading", async () => {
  const all = (await list(mark)).messages;
  expect(all[0]!.body).toBe("Mark előtt");
  expect(await unread(mark)).toBe(all.length - 1);
  expect(await unread(anna)).toBe(0); // hers are the only ones left

  const read = (seq: number) => mark.request("PUT", "/api/messages/read", { org: project, body: { seq } });
  expect((await read(all.at(-1)!.seq)).status).toBe(200);
  expect(await unread(mark)).toBe(0);
  await send(anna, "Új");
  await read(0); // a late request from another tab doesn't turn it back
  expect(await unread(mark)).toBe(1);
});

test("pages go back to the first message without gaps", async () => {
  for (let i = 0; i < MESSAGES_PAGE_SIZE; i++) await send(anna, `${i}`);
  const newest = await list(anna);
  expect(newest.messages).toHaveLength(MESSAGES_PAGE_SIZE);
  expect(newest.messages.at(-1)!.body).toBe(`${MESSAGES_PAGE_SIZE - 1}`);
  const older = await list(anna, `?before=${newest.next}`);
  expect(older.next).toBeNull();
  expect(older.messages[0]!.body).toBe("Mark előtt");
  const seqs = [...older.messages, ...newest.messages].map((m) => m.seq);
  expect(seqs).toEqual([...new Set(seqs)].sort((a, b) => a - b));
});
