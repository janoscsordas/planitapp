import { afterAll, beforeAll, expect, test } from "bun:test";
import { FREE_MEMBER_LIMIT } from "@planit/shared";
import { Client, createUser, sql, stop } from "./setup";

/* Free projects have at most FREE_MEMBER_LIMIT members, the owner included. */

let owner: Client;
let project: string;
let token: string;
let users = 0;

const newUser = () => createUser(`user${++users}`);

const createProject = async (by: Client, slug: string): Promise<string> =>
  (await by.request("POST", "/api/auth/organization/create", { body: { name: slug, slug } })).json.id;

async function createLink(by: Client, org: string): Promise<string> {
  const res = await by.request("POST", "/api/invite-links", { org, body: { role: "member", expiresInDays: null, maxUses: null } });
  expect(res.status).toBe(201);
  return res.json.link.token;
}

const invite = (by: Client, org: string, email: string, resend = false) =>
  by.request("POST", "/api/auth/organization/invite-member", { body: { organizationId: org, email, role: "member", ...(resend && { resend }) } });

const memberCount = async (org: string) => Number((await sql`select count(*) from member where organization_id = ${org}`)[0].count);

beforeAll(async () => {
  owner = await createUser("owner");
  project = await createProject(owner, "full-project");
  token = await createLink(owner, project);
});

afterAll(stop);

test("an invite link lets people in until the project is full", async () => {
  for (let i = 1; i < FREE_MEMBER_LIMIT; i++) {
    expect((await (await newUser()).request("POST", `/api/join/${token}`)).status).toBe(200);
  }
  expect(await memberCount(project)).toBe(FREE_MEMBER_LIMIT);

  const late = await newUser();
  const preview = await late.request("GET", `/api/join/${token}`);
  expect(preview.json.full).toBe(true);

  const refused = await late.request("POST", `/api/join/${token}`);
  expect(refused.status).toBe(403);
  expect(refused.json.code).toBe("ORGANIZATION_MEMBERSHIP_LIMIT_REACHED");
  expect(await memberCount(project)).toBe(FREE_MEMBER_LIMIT);
  // The refused join doesn't use up the link.
  const [link] = await sql`select uses from invite_link where token = ${token}`;
  expect(link.uses).toBe(FREE_MEMBER_LIMIT - 1);
});

test("a full project can't send email invitations", async () => {
  const res = await invite(owner, project, "someone@example.com");
  expect(res.status).toBe(403);
  expect(res.json.code).toBe("INVITATION_LIMIT_REACHED");
});

test("pending invitations count, so everyone invited can join", async () => {
  const other = await createProject(owner, "small-project");
  const link = await createLink(owner, other);
  // The owner and joiners leave room for exactly two invitations.
  for (let i = 1; i < FREE_MEMBER_LIMIT - 2; i++) {
    expect((await (await newUser()).request("POST", `/api/join/${link}`)).status).toBe(200);
  }
  expect((await invite(owner, other, "first@example.com")).status).toBe(200);
  expect((await invite(owner, other, "second@example.com")).status).toBe(200);
  expect((await invite(owner, other, "third@example.com")).json.code).toBe("INVITATION_LIMIT_REACHED");

  // Resending an invitation that's already out still works.
  expect((await invite(owner, other, "first@example.com", true)).status).toBe(200);

  // Cancelling one makes room again.
  const [pending] = await sql`select id from invitation where email = 'second@example.com' and organization_id = ${other}`;
  expect((await owner.request("POST", "/api/auth/organization/cancel-invitation", { body: { invitationId: pending.id } })).status).toBe(200);
  expect((await invite(owner, other, "third@example.com")).status).toBe(200);
});

test("expired invitations don't take up room", async () => {
  const other = await createProject(owner, "expiring-project");
  for (let i = 1; i < FREE_MEMBER_LIMIT; i++) expect((await invite(owner, other, `expiring${i}@example.com`)).status).toBe(200);
  expect((await invite(owner, other, "next@example.com")).json.code).toBe("INVITATION_LIMIT_REACHED");

  await sql`update invitation set expires_at = now() - interval '1 hour' where organization_id = ${other}`;
  expect((await invite(owner, other, "next@example.com")).status).toBe(200);
});
