import { beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWebHandler } from "../src/web";

let serve: (req: Request) => Promise<Response>;
let dir: string;

beforeAll(async () => {
  // A stand-in for apps/web/dist, next to a file that must stay out of reach.
  const parent = await mkdtemp(join(tmpdir(), "planit-web-"));
  dir = join(parent, "dist");
  await mkdir(join(dir, "assets"), { recursive: true });
  await Bun.write(join(dir, "index.html"), "<!doctype html><title>PlanitApp</title>");
  await Bun.write(join(dir, "assets", "app-abc123.js"), "console.log('app');".repeat(100));
  await Bun.write(join(dir, "favicon.svg"), "<svg></svg>");
  await Bun.write(join(parent, "secret.txt"), "secret");
  serve = createWebHandler(dir);
});

const get = (path: string, headers: Record<string, string> = {}) => serve(new Request(`http://localhost${path}`, { headers }));

test("pages of the app get index.html, checked again on every visit", async () => {
  for (const path of ["/", "/login", "/my-project/tasks", "/index.html"]) {
    const res = await get(path);
    expect(res.status, path).toBe(200);
    expect(await res.text(), path).toContain("<title>PlanitApp</title>");
    expect(res.headers.get("cache-control"), path).toBe("no-cache");
    expect(res.headers.get("x-frame-options"), path).toBe("SAMEORIGIN");
  }
});

test("hashed assets are cached forever, other files for an hour", async () => {
  const asset = await get("/assets/app-abc123.js");
  expect(asset.status).toBe(200);
  expect(asset.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  expect(asset.headers.get("content-type")).toContain("javascript");
  expect((await get("/favicon.svg")).headers.get("cache-control")).toBe("public, max-age=3600");
});

test("a missing asset is a 404, not the page", async () => {
  expect((await get("/assets/gone-123.js")).status).toBe(404);
});

test("text is gzipped when the browser accepts it", async () => {
  const res = await get("/assets/app-abc123.js", { "accept-encoding": "gzip, br" });
  expect(res.headers.get("content-encoding")).toBe("gzip");
  expect(new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(await res.arrayBuffer())))).toStartWith("console.log");
  expect((await get("/assets/app-abc123.js")).headers.get("content-encoding")).toBeNull();
});

test("nothing outside the build folder can be read", async () => {
  for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/%2e%2e/%2e%2e/secret.txt", "/..%2fsecret.txt"]) {
    const res = await get(path);
    expect(await res.text(), path).not.toContain("secret");
  }
});

test("only GET and HEAD", async () => {
  expect((await serve(new Request("http://localhost/", { method: "POST" }))).status).toBe(405);
  const head = await serve(new Request("http://localhost/", { method: "HEAD" }));
  expect(head.status).toBe(200);
  expect(await head.text()).toBe("");
});
