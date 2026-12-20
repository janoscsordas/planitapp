import { join, resolve, sep } from "node:path";
import { gzipSync } from "bun";

/*
 * Serves the built web app (apps/web/dist) when WEB_DIR is set, as it is in the Docker image. Then one container
 * answers everything on the domain: /api/* goes to the API, the rest comes from here, so no path routing is needed
 * in the proxy in front. In development WEB_DIR is unset and Vite serves the web app.
 */

/** Text files are gzipped once, the first time they're asked for, and kept in memory. The app is a few MB at most. */
const COMPRESSIBLE = /\.(html|js|css|json|svg|txt|map)$/;
const gzipped = new Map<string, Blob>();

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000",
};

export function createWebHandler(dir: string) {
  const root = resolve(dir);
  const index = join(root, "index.html");

  async function send(req: Request, path: string, cacheControl: string, status = 200): Promise<Response> {
    const file = Bun.file(path);
    const headers: Record<string, string> = { ...SECURITY_HEADERS, "Content-Type": file.type, "Cache-Control": cacheControl, Vary: "Accept-Encoding" };
    if (COMPRESSIBLE.test(path) && req.headers.get("accept-encoding")?.includes("gzip")) {
      let body = gzipped.get(path);
      if (!body) {
        body = new Blob([gzipSync(new Uint8Array(await file.arrayBuffer()))]);
        gzipped.set(path, body);
      }
      return new Response(req.method === "HEAD" ? null : body, { status, headers: { ...headers, "Content-Encoding": "gzip" } });
    }
    return new Response(req.method === "HEAD" ? null : file, { status, headers });
  }

  return async function serveWeb(req: Request): Promise<Response> {
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });

    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(req.url).pathname);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }
    const path = resolve(root, `.${pathname}`);
    // Never outside the build folder.
    if (path !== root && !path.startsWith(root + sep)) return new Response("Not Found", { status: 404 });

    if (path !== root && path !== index && (await Bun.file(path).exists())) {
      // Vite puts a hash of the contents in every name under assets/, so those never change.
      const immutable = pathname.startsWith("/assets/");
      return send(req, path, immutable ? "public, max-age=31536000, immutable" : "public, max-age=3600");
    }

    // A missing chunk must be an error, not the page: the app reloads itself on it (see apps/web/src/main.tsx).
    if (pathname.startsWith("/assets/")) return new Response("Not Found", { status: 404 });

    // Every other address is a page of the single-page app. Always checked again, so a deploy shows up at once.
    return send(req, index, "no-cache");
  };
}
