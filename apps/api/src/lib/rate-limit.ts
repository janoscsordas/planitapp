import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { isProd } from "../env";

/*
 * Rate limits for our own routes (Better Auth limits /api/auth/* itself, see auth.ts).
 * Fixed windows counted in memory, like the realtime hub: with more than one API process
 * every process would count on its own, and this would have to move to something shared.
 */

interface Rule {
  /** Seconds. */
  window: number;
  max: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/** Counts hits per key. `now` is only passed by tests. */
export function createLimiter({ window, max }: Rule) {
  const buckets = new Map<string, Bucket>();
  let nextPrune = 0;

  return {
    /** Counts a hit. Returns 0 when it's allowed, or else the seconds until it would be. */
    hit(key: string, now = Date.now()): number {
      if (now >= nextPrune) {
        for (const [k, b] of buckets) if (now >= b.resetAt) buckets.delete(k);
        nextPrune = now + window * 1000;
      }
      let bucket = buckets.get(key);
      if (!bucket || now >= bucket.resetAt) {
        bucket = { count: 0, resetAt: now + window * 1000 };
        buckets.set(key, bucket);
      }
      if (bucket.count >= max) return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      bucket.count++;
      return 0;
    },
  };
}

/**
 * The client's address as the reverse proxy (Caddy) reports it. Caddy replaces any X-Forwarded-For the client sent,
 * so there is one address in it; the last one is taken in case another proxy in front appends to it.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded || null;
}

/** Signed-in users are counted by account, everyone else by address. */
function defaultKey(c: Context): string {
  const user = c.get("user") as { id: string } | null | undefined;
  if (user) return `user:${user.id}`;
  return `ip:${clientIp(c.req.raw.headers) ?? "unknown"}`;
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function rateLimit(
  rule: Rule,
  {
    only = () => true,
    key = defaultKey,
    enabled = isProd,
  }: { only?: (c: Context) => boolean; key?: (c: Context) => string; enabled?: boolean } = {},
) {
  const limiter = createLimiter(rule);
  return createMiddleware(async (c, next) => {
    if (!enabled || !only(c)) return next();
    const retryAfter = limiter.hit(key(c));
    if (retryAfter > 0) {
      c.header("Retry-After", String(retryAfter));
      return c.json({ error: "Túl sok kérés. Várj egy kicsit, és próbáld újra." }, 429);
    }
    await next();
  });
}

export const isWrite = (c: Context) => WRITE_METHODS.has(c.req.method);
