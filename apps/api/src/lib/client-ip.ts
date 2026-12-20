import { getIP } from "better-auth/api";

/*
 * Who a request comes from, for the rate limits: the same answer for Better Auth's limiter (auth.ts) and ours
 * (lib/rate-limit.ts).
 *
 * In production the API sits behind Coolify's proxy (Traefik), which adds the address it got the request from to
 * the end of X-Forwarded-For. Depending on its settings, it may keep whatever the client sent before it. So the
 * addresses are read from the right, skipping the proxies' own private ones: the first other address is the one our
 * proxy saw, and nothing the client writes into the header can take its place.
 */
export const ipAddressOptions = {
  ipAddressHeaders: ["x-forwarded-for"],
  trustedProxies: [
    "127.0.0.0/8",
    "10.0.0.0/8",
    "172.16.0.0/12", // Docker's networks
    "192.168.0.0/16",
    "::1/128",
    "fc00::/7",
  ],
};

/** The client's address, or null when there is none (no proxy in front, like in development). */
export function clientIp(headers: Headers): string | null {
  return getIP(headers, { advanced: { ipAddress: ipAddressOptions } });
}
