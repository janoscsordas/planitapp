import { afterAll, beforeAll, expect, test } from "bun:test";
import { ISSUES_PAGE_SIZE, mentionToken, type Issue, type RealtimeEvent } from "@planit/shared";
import { Client, createUser, sql, stop } from "./setup";

/** Hibajegyek. Anna owns the project, Mark is a member, Admin is an admin, the outsider has a project of their own. */

let anna: Client;
let mark: Client;
let admin: Client;
let outsider: Client;
let project: string;
let ownProject: string;
let ids: { anna: string; mark: string };

const createProject = async (owner: Client, slug: string): Promise<string> =>
  (await owner.request("POST", "/api/auth/organization/create", { body: { name: slug, slug } })).json.id;
const join = async (owner: Client, user: Client, role: "member" | "admin") => {
  const link = (await owner.request("POST", "/api/invite-links", { org: project, body: { role, expiresInDays: 7, maxUses: null } })).json.link;
  expect((await user.request("POST", `/api/join/${link.token}`)).status).toBe(200);
};
const createIssue = async (user: Client, body: Record<string, unknown>, org = project) => user.request("POST", "/api/issues", { org, body });
const comment = (user: Client, issueId: string, body = "Megnéztem") =>
  user.request("POST", "/api/messages", { org: project, body: { id: crypto.randomUUID(), body, issueId } });

beforeAll(async () => {
  anna = await createUser("anna");
  mark = await createUser("mark");
  admin = await createUser("admin");
  outsider = await createUser("outsider");
  const users = await sql`select id, name from "user"`;
  ids = Object.fromEntries(users.map((u: { id: string; name: string }) => [u.name, u.id])) as typeof ids;
  project = await createProject(anna, "annas-project");
  ownProject = await createProject(outsider, "outsiders-project");
  await join(anna, mark, "member");
  await join(anna, admin, "admin");
});

afterAll(stop);

test("they're numbered in each project, with a task, labels and an author", async () => {
  const task = (await anna.request("POST", "/api/tasks", { org: project, body: { title: "Bejelentkezés" } })).json.task;
  const first = await createIssue(mark, { title: "  Safari nem enged be ", labels: ["Hiba", "hiba", "sürgős"], taskId: task.id });
  expect(first.status).toBe(201);
  expect(first.json.issue).toMatchObject({
    number: 1,
    title: "Safari nem enged be",
    labels: ["hiba", "sürgős"],
    status: "open",
    task: { id: task.id, title: "Bejelentkezés" },
    author: { id: ids.mark, name: "mark" },
    closedBy: null,
    commentCount: 0,
  });
  expect((await createIssue(anna, { title: "Második" })).json.issue.number).toBe(2);
  expect((await createIssue(outsider, { title: "Máshol" }, ownProject)).json.issue.number).toBe(1);
});

test("a task of another project can't be linked", async () => {
  const theirs = (await outsider.request("POST", "/api/tasks", { org: ownProject, body: { title: "Titok" } })).json.task;
  expect((await createIssue(anna, { title: "Lopás", taskId: theirs.id })).status).toBe(400);
});

test("outsiders see nothing of them", async () => {
  const issue: Issue = (await createIssue(anna, { title: "Belső" })).json.issue;
  expect((await outsider.request("GET", `/api/issues/${issue.id}`, { org: ownProject })).status).toBe(404);
  expect((await outsider.request("GET", `/api/issues/${issue.id}`, { org: project })).status).toBe(403);
  expect((await outsider.request("GET", `/api/messages?issueId=${issue.id}`, { org: ownProject })).status).toBe(404);
  const sent = await outsider.request("POST", "/api/messages", { org: ownProject, body: { id: crypto.randomUUID(), body: "hi", issueId: issue.id } });
  expect(sent.status).toBe(404);
  expect((await outsider.request("PUT", `/api/issues/${issue.id}/status`, { org: ownProject, body: { status: "closed" } })).status).toBe(404);
});

test("only the creator, admins and the owner can edit, close and delete one", async () => {
  const issue: Issue = (await createIssue(mark, { title: "Mark hibajegye" })).json.issue;
  const others: Issue = (await createIssue(anna, { title: "Anna hibajegye" })).json.issue;

  expect((await mark.request("PATCH", `/api/issues/${others.id}`, { org: project, body: { title: "x" } })).status).toBe(403);
  expect((await mark.request("PUT", `/api/issues/${others.id}/status`, { org: project, body: { status: "closed" } })).status).toBe(403);
  expect((await mark.request("DELETE", `/api/issues/${others.id}`, { org: project })).status).toBe(403);

  const edited = await mark.request("PATCH", `/api/issues/${issue.id}`, { org: project, body: { title: "Új cím", labels: ["kérdés"] } });
  expect(edited.json.issue).toMatchObject({ title: "Új cím", labels: ["kérdés"] });

  const closed = await admin.request("PUT", `/api/issues/${issue.id}/status`, { org: project, body: { status: "closed" } });
  expect(closed.json.issue).toMatchObject({ status: "closed", closedBy: { name: "admin" } });
  expect(closed.json.issue.closedAt).toBeString();

  const reopened = await mark.request("PUT", `/api/issues/${issue.id}/status`, { org: project, body: { status: "open" } });
  expect(reopened.json.issue).toMatchObject({ status: "open", closedBy: null, closedAt: null });

  expect((await anna.request("DELETE", `/api/issues/${issue.id}`, { org: project })).status).toBe(200);
  expect((await anna.request("GET", `/api/issues/${issue.id}`, { org: project })).status).toBe(404);
});

test("the thread is live, apart from the chat room, and closed ones take no comments", async () => {
  const issue: Issue = (await createIssue(anna, { title: "Beszélgetős" })).json.issue;
  const ws = (await mark.connect(project))!;
  const events: RealtimeEvent[] = [];
  ws.onmessage = (e) => events.push(JSON.parse(e.data));

  const unreadBefore = (await mark.request("GET", "/api/messages/unread", { org: project })).json.unread;
  const sent = await comment(anna, issue.id, `${mentionToken({ type: "user", id: ids.mark })} ránéznél?`);
  expect(sent.status).toBe(201);
  expect(sent.json.message.issueId).toBe(issue.id);

  const thread = (await mark.request("GET", `/api/messages?issueId=${issue.id}`, { org: project })).json.messages;
  expect(thread.map((m: { id: string }) => m.id)).toEqual([sent.json.message.id]);
  const room = (await mark.request("GET", "/api/messages", { org: project })).json.messages;
  expect(room.some((m: { id: string }) => m.id === sent.json.message.id)).toBe(false);
  expect((await mark.request("GET", "/api/messages/unread", { org: project })).json.unread).toBe(unreadBefore);

  await Bun.sleep(50);
  expect(events).toContainEqual({ type: "message.created", message: sent.json.message });
  expect(events.some((e) => e.type === "issue.saved" && e.issue.id === issue.id && e.issue.commentCount === 1)).toBe(true);
  ws.close();

  // The mention points at the hibajegy, and reading the thread reads it.
  const inbox = (await mark.request("GET", "/api/notifications", { org: project })).json;
  const mention = inbox.notifications.find((n: { message: { issue: { id: string } | null } | null }) => n.message?.issue?.id === issue.id);
  expect(mention).toMatchObject({ type: "mention", readAt: null, message: { issue: { id: issue.id, number: issue.number, title: "Beszélgetős" } } });
  await mark.request("PUT", `/api/issues/${issue.id}/read`, { org: project });
  const after = (await mark.request("GET", "/api/notifications", { org: project })).json;
  expect(after.notifications.find((n: { id: string }) => n.id === mention.id).readAt).toBeString();

  await anna.request("PUT", `/api/issues/${issue.id}/status`, { org: project, body: { status: "closed" } });
  expect((await comment(mark, issue.id)).status).toBe(409);

  // Deleting it takes the thread with it.
  await anna.request("DELETE", `/api/issues/${issue.id}`, { org: project });
  const [{ count }] = await sql`select count(*)::int as count from message where id = ${sent.json.message.id}`;
  expect(count).toBe(0);
});

test("the list has pages of 25, filters, and counts by status", async () => {
  const fresh = await createProject(anna, "lapozas");
  for (let i = 1; i <= ISSUES_PAGE_SIZE + 5; i++) {
    await createIssue(anna, { title: `Hiba ${i}`, labels: i % 2 ? ["páratlan"] : [] }, fresh);
  }
  const closing = (await anna.request("GET", "/api/issues?q=%233", { org: fresh })).json.issues[0];
  expect(closing.title).toBe("Hiba 3");
  await anna.request("PUT", `/api/issues/${closing.id}/status`, { org: fresh, body: { status: "closed" } });

  const first = (await anna.request("GET", "/api/issues", { org: fresh })).json;
  expect(first).toMatchObject({ total: 29, counts: { open: 29, closed: 1 }, page: 1, pageSize: ISSUES_PAGE_SIZE });
  expect(first.issues).toHaveLength(ISSUES_PAGE_SIZE);
  expect(first.issues[0].number).toBe(30); // newest first

  const second = (await anna.request("GET", "/api/issues?page=2", { org: fresh })).json;
  expect(second.issues.map((i: Issue) => i.number)).toEqual([5, 4, 2, 1]);

  const all = (await anna.request("GET", "/api/issues?status=all&page=2", { org: fresh })).json;
  expect(all.total).toBe(30);
  expect(all.issues).toHaveLength(5);

  const odd = (await anna.request("GET", "/api/issues?label=p%C3%A1ratlan&status=all", { org: fresh })).json;
  expect(odd.total).toBe(15);
  expect((await anna.request("GET", "/api/issues?status=closed", { org: fresh })).json.issues.map((i: Issue) => i.number)).toEqual([3]);

  // Wildcards are taken literally.
  expect((await anna.request("GET", "/api/issues?q=%25&status=all", { org: fresh })).json.total).toBe(0);

  expect((await anna.request("GET", "/api/issues/labels", { org: fresh })).json.labels).toEqual(["páratlan"]);
});
