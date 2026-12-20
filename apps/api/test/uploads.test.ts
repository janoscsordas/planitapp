import { afterAll, beforeAll, expect, test } from "bun:test";
import { apiUrl, Client, createUser, stop } from "./setup";

/*
 * Avatars from upload to deletion, through whichever storage the API uses: the UPLOADS_DIR folder, or a bucket when
 * TEST_S3_ENDPOINT, TEST_S3_BUCKET, TEST_S3_ACCESS_KEY_ID and TEST_S3_SECRET_ACCESS_KEY are set.
 */

let anna: Client;

beforeAll(async () => {
  anna = await createUser("anna");
});

afterAll(stop);

// The smallest valid PNG: one transparent pixel.
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

async function upload(bytes: Uint8Array): Promise<string> {
  const form = new FormData();
  form.append("file", new File([bytes], "avatar.png", { type: "image/png" }));
  const res = await fetch(new URL("/api/me/avatar", apiUrl), { method: "POST", headers: { cookie: anna.cookie, origin: "http://localhost:5173" }, body: form });
  expect(res.status).toBe(200);
  return ((await res.json()) as { image: string }).image;
}

test("an uploaded avatar is served, cached for good, and deleted when replaced or removed", async () => {
  const first = await upload(PNG);
  expect(first).toStartWith("/api/uploads/avatars/");

  const served = await fetch(new URL(first, apiUrl));
  expect(served.status).toBe(200);
  expect(served.headers.get("content-type")).toBe("image/png");
  expect(served.headers.get("cache-control")).toContain("immutable");
  expect(new Uint8Array(await served.arrayBuffer())).toEqual(PNG);

  const second = await upload(PNG);
  expect(second).not.toBe(first);
  expect((await new Client().request("GET", first)).status).toBe(404);
  expect((await new Client().request("GET", second)).status).toBe(200);

  expect((await anna.request("DELETE", "/api/me/avatar")).status).toBe(200);
  expect((await new Client().request("GET", second)).status).toBe(404);
});

test("only names the API generates can be read", async () => {
  for (const path of ["/api/uploads/avatars/..%2f..%2fetc%2fpasswd", "/api/uploads/avatars/x.svg", "/api/uploads/other/x.png"]) {
    expect((await new Client().request("GET", path)).status, path).toBe(404);
  }
});
