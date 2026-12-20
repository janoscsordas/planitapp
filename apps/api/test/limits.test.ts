import { expect, test } from "bun:test";
import { Hono } from "hono";

// No database or server here, but src/env.ts still checks these when it's loaded.
Object.assign(process.env, {
  NODE_ENV: "development",
  DATABASE_URL: "postgres://unused@localhost/unused",
  BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only-for-tests",
});
const { createLimiter, isWrite, rateLimit } = await import("../src/lib/rate-limit");
const { clientIp } = await import("../src/lib/client-ip");

test("a limiter lets max hits through per window, then says how long to wait", () => {
  const limiter = createLimiter({ window: 60, max: 2 });
  expect(limiter.hit("a", 0)).toBe(0);
  expect(limiter.hit("a", 1_000)).toBe(0);
  expect(limiter.hit("a", 2_000)).toBe(58);
  expect(limiter.hit("b", 2_000)).toBe(0); // everyone has their own count
  expect(limiter.hit("a", 60_000)).toBe(0); // a new window
});

test("the client address is the last one in X-Forwarded-For that isn't a proxy", () => {
  const ip = (forwarded: string) => clientIp(new Headers({ "x-forwarded-for": forwarded }));
  expect(ip("203.0.113.7")).toBe("203.0.113.7");
  // What the client wrote comes first; the proxy adds the address it saw at the end.
  expect(ip("1.2.3.4, 203.0.113.7")).toBe("203.0.113.7");
  // Proxies on our own (private) networks are skipped.
  expect(ip("203.0.113.7, 172.18.0.5")).toBe("203.0.113.7");
  expect(ip("1.2.3.4, 203.0.113.7, 10.0.1.2")).toBe("203.0.113.7");
});

function appWith(middleware: ReturnType<typeof rateLimit>) {
  return new Hono().use(middleware).all("/", (c) => c.text("ok"));
}
const from = (ip: string, method = "POST") => new Request("http://x/", { method, headers: { "x-forwarded-for": ip } });

test("over the limit the API answers 429 with Retry-After", async () => {
  const app = appWith(rateLimit({ window: 60, max: 1 }, { enabled: true }));
  expect((await app.request(from("203.0.113.7"))).status).toBe(200);
  const refused = await app.request(from("203.0.113.7"));
  expect(refused.status).toBe(429);
  expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(((await refused.json()) as { error: unknown }).error).toBeString();
  expect((await app.request(from("198.51.100.1"))).status).toBe(200);
});

test("a write limit leaves reads alone", async () => {
  const app = appWith(rateLimit({ window: 60, max: 1 }, { only: isWrite, enabled: true }));
  await app.request(from("203.0.113.7"));
  expect((await app.request(from("203.0.113.7", "GET"))).status).toBe(200);
  expect((await app.request(from("203.0.113.7", "DELETE"))).status).toBe(429);
});

test("limits are off unless enabled", async () => {
  const app = appWith(rateLimit({ window: 60, max: 1 }, { enabled: false }));
  await app.request(from("203.0.113.7"));
  expect((await app.request(from("203.0.113.7"))).status).toBe(200);
});

/** Loads src/env.ts in a process of its own (it exits on bad settings). */
async function loadEnv(vars: Record<string, string>) {
  const proc = Bun.spawn(["bun", "-e", `await import(${JSON.stringify(new URL("../src/env.ts", import.meta.url).pathname)})`], {
    // Not inherited, and from a folder without a .env, so only these count.
    cwd: "/",
    env: { PATH: process.env.PATH ?? "", DATABASE_URL: "postgres://unused@localhost/unused", BETTER_AUTH_SECRET: "x".repeat(32), ...vars },
    stdout: "pipe",
    stderr: "pipe",
  });
  return { exitCode: await proc.exited, output: await new Response(proc.stderr).text() };
}

const production = {
  NODE_ENV: "production",
  APP_URL: "https://planitapp.hu",
  RESEND_API_KEY: "re_123",
  EMAIL_FROM: "PlanitApp <noreply@planitapp.hu>",
};

test("production starts with complete settings", async () => {
  expect((await loadEnv(production)).exitCode).toBe(0);
});

test("production refuses to start with development fallbacks", async () => {
  for (const [name, value] of [
    ["RESEND_API_KEY", ""],
    ["EMAIL_FROM", "PlanitApp <onboarding@resend.dev>"],
    ["APP_URL", "http://planitapp.hu"],
  ] as const) {
    const { exitCode, output } = await loadEnv({ ...production, [name]: value });
    expect(exitCode, name).toBe(1);
    expect(output, name).toContain(name);
  }
});

test("development works without them", async () => {
  expect((await loadEnv({ NODE_ENV: "development" })).exitCode).toBe(0);
});

test("GitHub needs both its ID and secret", async () => {
  const { exitCode, output } = await loadEnv({ NODE_ENV: "development", GITHUB_CLIENT_ID: "abc" });
  expect(exitCode).toBe(1);
  expect(output).toContain("GITHUB_CLIENT_SECRET");
});
