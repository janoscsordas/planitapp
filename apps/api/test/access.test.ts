import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { REALTIME_REVOKED } from "@planit/shared";
import { Client, createUser, registeredRoutes, sql, stop } from "./setup";

/** Who can get at a project's data. Anna owns one, Mark is a plain member of it, the outsider only has one of their own. */

const SECRET = "Titkos feladat";

let anna: Client;
let mark: Client;
let outsider: Client;
const signedOut = new Client();

let project: string;
let ownProject: string; // the outsider's
let annasMemberId: string;
let marksMemberId: string;
let taskId: string;
let link: { id: string; token: string };

async function createProject(owner: Client, slug: string) {
  const { status, json } = await owner.request("POST", "/api/auth/organization/create", { body: { name: slug, slug } });
  expect(status).toBe(200);
  return json as { id: string; members: { id: string }[] };
}

beforeAll(async () => {
  anna = await createUser("anna");
  mark = await createUser("mark");
  outsider = await createUser("outsider");

  const created = await createProject(anna, "annas-project");
  project = created.id;
  annasMemberId = created.members[0]!.id;
  ownProject = (await createProject(outsider, "outsiders-project")).id;

  taskId = (await anna.request("POST", "/api/tasks", { org: project, body: { title: SECRET } })).json.task.id;
  const body = { role: "member", expiresInDays: 7, maxUses: null };
  link = (await anna.request("POST", "/api/invite-links", { org: project, body })).json.link;

  expect((await mark.request("POST", `/api/join/${link.token}`)).status).toBe(200);
  const [member] = await sql`select id from member where organization_id = ${project} and role = 'member'`;
  marksMemberId = member.id;
});

afterAll(stop);

/** The project as Anna sees it, to check that refused requests really changed nothing. */
async function snapshot() {
  const [tasks, links, details] = await Promise.all([
    anna.request("GET", "/api/tasks", { org: project }),
    anna.request("GET", "/api/invite-links", { org: project }),
    anna.request("GET", `/api/auth/organization/get-full-organization?organizationId=${project}`),
  ]);
  expect([tasks.status, links.status, details.status]).toEqual([200, 200, 200]);
  return { tasks: tasks.json, links: links.json, details: details.json };
}

async function expectUnchanged(run: () => Promise<void>) {
  const before = await snapshot();
  await run();
  expect(await snapshot()).toEqual(before);
}

test("members can use the project", async () => {
  // Otherwise the tests below could pass because everything is refused.
  for (const user of [anna, mark]) {
    const { status, text } = await user.request("GET", "/api/tasks", { org: project });
    expect(status).toBe(200);
    expect(text).toContain(SECRET);
    const ws = await user.connect(project);
    expect(ws).not.toBeNull();
    ws!.close();
  }
});

describe("every route", () => {
  /** Open to anyone. Better Auth checks access itself: see "project settings" below. */
  const PUBLIC = ["/api/auth/*", "/api/health", "/api/uploads/:namespace/:name"];
  /** For every signed-in user, and not about a project they name. */
  const SIGNED_IN = ["/api/me", "/api/me/organizations", "/api/me/avatar", "/api/join/:token"];

  const closed = registeredRoutes.filter(([, path]) => !PUBLIC.includes(path));
  const projectRoutes = closed.filter(([, path]) => !SIGNED_IN.includes(path));

  const fill = (path: string) => path.replace(":token", link.token).replace(":id", path.includes("/invite-links") ? link.id : taskId);

  test("is found", () => {
    expect(projectRoutes.length).toBeGreaterThanOrEqual(8);
  });

  test.each(closed)("%s %s needs signing in", async (method, path) => {
    expect((await signedOut.request(method, fill(path), { org: project })).status).toBe(401);
  });

  test.each(projectRoutes)("%s %s refuses outsiders", async (method, path) => {
    const { status, text } = await outsider.request(method, fill(path), { org: project });
    expect(status).toBe(403);
    expect(text).not.toContain(SECRET);
  });
});

describe("outsiders naming their own project", () => {
  test.each([
    ["edit", "PATCH", "", { title: "x" }],
    ["move", "POST", "/move", { status: "done", beforeId: null }],
    ["delete", "DELETE", "", undefined],
  ] as const)("can't %s somebody else's task", (_, method, suffix, body) =>
    expectUnchanged(async () => {
      expect((await outsider.request(method, `/api/tasks/${taskId}${suffix}`, { org: ownProject, body })).status).toBe(404);
    }),
  );

  test("can't revoke somebody else's invite link", () =>
    expectUnchanged(async () => {
      expect((await outsider.request("DELETE", `/api/invite-links/${link.id}`, { org: ownProject })).status).toBe(404);
    }));

  test("can't assign members of other projects", async () => {
    const body = { title: "x", assigneeIds: [annasMemberId] };
    expect((await outsider.request("POST", "/api/tasks", { org: ownProject, body })).status).toBe(400);
  });

  test("only list their own projects", async () => {
    const { json } = await outsider.request("GET", "/api/me/organizations");
    expect(json.organizations.map((o: { id: string }) => o.id)).toEqual([ownProject]);
  });
});

/** Better Auth's endpoints. A function, because the ids only exist once the tests run. */
const reads = () => [
  `get-full-organization?organizationId=${project}`,
  "get-full-organization?organizationSlug=annas-project",
  `list-members?organizationId=${project}`,
  "list-members?organizationSlug=annas-project",
  `list-invitations?organizationId=${project}`,
];
const changes = () =>
  [
    ["update", { data: { name: "x" } }],
    ["delete", {}],
    ["invite-member", { email: "outsider@example.com", role: "admin" }],
    ["remove-member", { memberIdOrEmail: annasMemberId }],
    ["update-member-role", { memberId: annasMemberId, role: "member" }],
    ["update-member-role", { memberId: marksMemberId, role: "owner" }],
    ["add-member", { userId: "x", role: "owner" }],
  ] as const;

describe("project settings", () => {
  test.each([
    ["outsiders", () => outsider],
    ["signed-out visitors", () => signedOut],
  ] as const)("%s can't see them", async (_, user) => {
    for (const path of reads()) {
      const { status, text } = await user().request("GET", `/api/auth/organization/${path}`);
      expect(status, path).toBeGreaterThanOrEqual(400);
      expect(status, path).toBeLessThan(500);
      expect(text, path).not.toContain("anna@example.com");
    }
  });

  test.each([
    ["outsiders", () => outsider],
    ["signed-out visitors", () => signedOut],
    ["plain members", () => mark],
  ] as const)("%s can't change them", (_, user) =>
    expectUnchanged(async () => {
      for (const [action, body] of changes()) {
        const { status } = await user().request("POST", `/api/auth/organization/${action}`, { body: { organizationId: project, ...body } });
        expect(status, action).toBeGreaterThanOrEqual(400);
        expect(status, action).toBeLessThan(500);
      }
    }),
  );

  test("outsiders can't make the project their active one", async () => {
    const { status } = await outsider.request("POST", "/api/auth/organization/set-active", { body: { organizationId: project } });
    expect(status).toBe(403);
    expect((await outsider.request("GET", "/api/tasks")).text).not.toContain(SECRET);
  });
});

describe("plain members", () => {
  test("can't manage invite links", () =>
    expectUnchanged(async () => {
      const body = { role: "member", expiresInDays: null, maxUses: null };
      expect((await mark.request("GET", "/api/invite-links", { org: project })).status).toBe(403);
      expect((await mark.request("POST", "/api/invite-links", { org: project, body })).status).toBe(403);
      expect((await mark.request("DELETE", `/api/invite-links/${link.id}`, { org: project })).status).toBe(403);
    }));

  test("can only delete their own tasks", async () => {
    expect((await mark.request("DELETE", `/api/tasks/${taskId}`, { org: project })).status).toBe(403);
    const own = (await mark.request("POST", "/api/tasks", { org: project, body: { title: "Saját" } })).json.task;
    expect((await mark.request("DELETE", `/api/tasks/${own.id}`, { org: project })).status).toBe(200);
  });
});

describe("realtime", () => {
  test("refuses outsiders and signed-out visitors", async () => {
    expect(await outsider.connect(project)).toBeNull();
    expect(await signedOut.connect(project)).toBeNull();
  });

  test("refuses other websites, even with a member's cookies", async () => {
    expect(await anna.connect(project, "https://example.com")).toBeNull();
  });
});

test("revoked invite links don't let anyone in", async () => {
  const body = { role: "member", expiresInDays: null, maxUses: null };
  const revoked = (await anna.request("POST", "/api/invite-links", { org: project, body })).json.link;
  expect((await anna.request("DELETE", `/api/invite-links/${revoked.id}`, { org: project })).status).toBe(200);
  expect((await outsider.request("POST", `/api/join/${revoked.token}`)).status).toBe(410);
  expect((await outsider.request("GET", "/api/tasks", { org: project })).status).toBe(403);
});

// Last, because Mark is gone afterwards.
test("removed members lose access at once", async () => {
  const ws = (await mark.connect(project))!;
  const closed = new Promise<number>((resolve) => (ws.onclose = (e) => resolve(e.code)));

  const body = { organizationId: project, memberIdOrEmail: marksMemberId };
  expect((await anna.request("POST", "/api/auth/organization/remove-member", { body })).status).toBe(200);

  expect(await closed).toBe(REALTIME_REVOKED);
  expect((await mark.request("GET", "/api/tasks", { org: project })).status).toBe(403);
  expect(await mark.connect(project)).toBeNull();
});
