import { afterAll, beforeAll, expect, test } from "bun:test";
import { mentionToken, type NotificationItem, type RealtimeEvent } from "@planit/shared";
import { Client, createUser, sql, stop } from "./setup";

/** Anna owns the project, Mark and Eszter are members of it. */

let anna: Client;
let mark: Client;
let eszter: Client;
let project: string;
let userId: Record<string, string>;
let memberId: Record<string, string>;

const inbox = async (user: Client) =>
  (await user.request("GET", "/api/notifications", { org: project })).json as { notifications: NotificationItem[]; unread: number };
/** The unread ones, oldest first, as "actor type subject". */
const unread = async (user: Client) =>
  (await inbox(user)).notifications
    .filter((n) => !n.readAt)
    .map((n) => `${n.actor?.name} ${n.type} ${n.task?.title ?? n.message?.text}`)
    .reverse();
const readAll = (user: Client) => user.request("PUT", "/api/notifications/read", { org: project, body: {} });
const send = async (user: Client, body: string) =>
  (await user.request("POST", "/api/messages", { org: project, body: { id: crypto.randomUUID(), body } })).json.message;
const createTask = async (user: Client, title: string, assignees: string[] = []) =>
  (await user.request("POST", "/api/tasks", { org: project, body: { title, assigneeIds: assignees.map((a) => memberId[a]) } })).json.task.id as string;
const edit = async (user: Client, id: string, body: object) =>
  expect((await user.request("PATCH", `/api/tasks/${id}`, { org: project, body })).status).toBe(200);
const at = (name: string) => mentionToken({ type: "user", id: userId[name]! });

beforeAll(async () => {
  [anna, mark, eszter] = [await createUser("anna"), await createUser("mark"), await createUser("eszter")];
  project = (await anna.request("POST", "/api/auth/organization/create", { body: { name: "p", slug: "annas-project" } })).json.id;
  const link = (await anna.request("POST", "/api/invite-links", { org: project, body: { role: "member", expiresInDays: 7, maxUses: null } })).json.link;
  for (const user of [mark, eszter]) expect((await user.request("POST", `/api/join/${link.token}`)).status).toBe(200);
  const rows = await sql`select u.name, u.id as user_id, m.id as member_id from "user" u join member m on m.user_id = u.id`;
  userId = Object.fromEntries(rows.map((r: any) => [r.name, r.user_id]));
  memberId = Object.fromEntries(rows.map((r: any) => [r.name, r.member_id]));
});

afterAll(stop);

test("only those mentioned are notified, and live", async () => {
  const events: Record<string, RealtimeEvent[]> = { mark: [], eszter: [] };
  const sockets = [];
  for (const [name, user] of [["mark", mark], ["eszter", eszter]] as const) {
    const ws = (await user.connect(project))!;
    ws.onmessage = (e) => events[name]!.push(JSON.parse(e.data));
    sockets.push(ws);
  }
  const message = await send(anna, `${at("mark")} és ${at("anna")}, nézzétek!`);
  expect(await unread(mark)).toEqual(["anna mention @mark és @anna, nézzétek!"]);
  expect(await unread(anna)).toEqual([]); // her own message
  expect(await unread(eszter)).toEqual([]);
  await Bun.sleep(50);
  expect(events.mark!.filter((e) => e.type === "notifications.changed")).toHaveLength(1);
  expect(events.eszter!.filter((e) => e.type === "notifications.changed")).toHaveLength(0);
  for (const ws of sockets) ws.close();

  // Editing only notifies those who weren't mentioned before.
  await anna.request("PATCH", `/api/messages/${message.id}`, { org: project, body: { body: `${at("mark")} ${at("eszter")}` } });
  expect(await unread(mark)).toHaveLength(1);
  expect(await unread(eszter)).toHaveLength(1);

  // Reading the chat counts, and so does deleting the message.
  await mark.request("PUT", "/api/messages/read", { org: project, body: { seq: message.seq } });
  expect((await inbox(mark)).unread).toBe(0);
  await anna.request("DELETE", `/api/messages/${message.id}`, { org: project });
  expect((await inbox(eszter)).notifications).toEqual([]);
});

test("tasks notify those assigned and the creator, but not whoever changed them", async () => {
  const id = await createTask(anna, "Terv", ["anna", "mark"]);
  expect(await unread(mark)).toEqual(["anna assigned Terv"]);
  expect(await unread(anna)).toEqual([]);
  await readAll(mark);

  await edit(mark, id, { title: "Új terv", priority: "high", status: "review" }); // not worth a notification
  expect(await unread(anna)).toEqual([]);
  await edit(mark, id, { dueDate: "2030-01-01" });
  await mark.request("POST", `/api/tasks/${id}/move`, { org: project, body: { status: "done", beforeId: null } });
  expect(await unread(anna)).toEqual(["mark due_changed Új terv", "mark completed Új terv"]);
  expect(await unread(mark)).toEqual([]);

  // Back and forth leaves only the latest.
  await edit(mark, id, { status: "todo" });
  await edit(mark, id, { dueDate: null });
  expect(await unread(anna)).toEqual(["mark reopened Új terv", "mark due_changed Új terv"]);

  // Being assigned is all the new one hears about, and it's taken back when they're unassigned before seeing it.
  await edit(anna, id, { assigneeIds: [memberId.mark, memberId.eszter], status: "done" });
  expect(await unread(eszter)).toEqual(["anna assigned Új terv"]);
  expect(await unread(mark)).toEqual(["anna completed Új terv"]);
  await edit(anna, id, { assigneeIds: [memberId.mark] });
  expect(await unread(eszter)).toEqual([]);

  await anna.request("DELETE", `/api/tasks/${id}`, { org: project });
  expect((await inbox(mark)).notifications).toEqual([]);
});

test("a task that's nobody's doesn't notify anyone", async () => {
  const id = await createTask(anna, "Gazdátlan");
  await sql`update task set created_by = null where id = ${id}`; // her account was deleted
  await edit(mark, id, { status: "done" });
  expect(await unread(anna)).toEqual([]);
  expect(await unread(eszter)).toEqual([]);
});

test("people can only read and mark their own", async () => {
  await createTask(anna, "Egy", ["mark"]);
  await createTask(anna, "Kettő", ["mark"]);
  const [{ id }] = (await inbox(mark)).notifications as [NotificationItem];
  const read = (user: Client) => user.request("PUT", "/api/notifications/read", { org: project, body: { id } });
  await read(eszter);
  expect((await inbox(mark)).unread).toBe(2);
  await read(mark);
  expect(await unread(mark)).toEqual(["anna assigned Egy"]);
  await readAll(mark);
  expect((await inbox(mark)).unread).toBe(0);
});

test("people can delete their own, one at a time or all those read", async () => {
  await readAll(mark);
  await createTask(anna, "Három", ["mark"]);
  await createTask(anna, "Négy", ["mark"]);
  const before = (await inbox(mark)).notifications;
  const [newest] = before as [NotificationItem];
  const remove = (user: Client, id: string) => user.request("DELETE", `/api/notifications/${id}`, { org: project });

  // Someone else's: nothing happens.
  expect((await remove(eszter, newest.id)).status).toBe(200);
  expect((await inbox(mark)).notifications).toHaveLength(before.length);

  // An unread one can be dismissed, and the count follows.
  expect((await remove(mark, newest.id)).status).toBe(200);
  const after = await inbox(mark);
  expect(after.notifications.map((n) => n.id)).not.toContain(newest.id);
  expect(after.unread).toBe(1);

  // Clearing the read ones keeps the unread one.
  expect((await mark.request("DELETE", "/api/notifications/read", { org: project })).status).toBe(200);
  expect(await unread(mark)).toEqual(["anna assigned Három"]);
  expect((await inbox(mark)).notifications).toHaveLength(1);
});
