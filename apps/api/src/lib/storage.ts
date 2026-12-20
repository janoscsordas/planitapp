import { mkdir, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { S3Client } from "bun";
import { env } from "../env";

/*
 * File storage for uploads (avatars). In production: an S3-compatible bucket such as Cloudflare R2, so nothing is
 * kept on the server and a new container or VPS loses nothing. Without S3_* settings (development, tests): a folder
 * on disk, UPLOADS_DIR.
 *
 * Files are always served through the API (routes/uploads.ts), so their URLs stay the same whichever storage is used
 * and the bucket can stay private. Files are immutable (a new name per upload), so browsers cache them for good.
 */

/** Only names we generate: `<namespace>/<safe-name>.<ext>` */
const SAFE_KEY = /^[a-z]+\/[A-Za-z0-9_-]+\.(png|jpg|webp)$/;

const TYPES = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;
const typeOf = (key: string) => TYPES[key.slice(key.lastIndexOf(".") + 1) as keyof typeof TYPES];

export const PUBLIC_UPLOADS_PREFIX = "/api/uploads/";

interface Backend {
  write(key: string, data: Uint8Array, type: string): Promise<void>;
  /** Null when there is no such file. */
  read(key: string): Promise<Blob | null>;
  remove(key: string): Promise<void>;
}

function diskBackend(dir: string): Backend {
  const root = resolve(dir);
  return {
    async write(key, data) {
      const path = join(root, key);
      await mkdir(dirname(path), { recursive: true });
      await Bun.write(path, data);
    },
    async read(key) {
      const file = Bun.file(join(root, key));
      return (await file.exists()) ? file : null;
    },
    async remove(key) {
      await unlink(join(root, key)).catch(() => {});
    },
  };
}

function bucketBackend(options: { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string }): Backend {
  // R2 takes "auto" as the region; other S3-compatible services ignore it when the endpoint is given.
  const client = new S3Client({ ...options, region: "auto" });
  return {
    async write(key, data, type) {
      await client.write(key, data, { type });
    },
    async read(key) {
      try {
        // Avatars are small, so one request for the whole file beats asking whether it exists first.
        return new Blob([await client.file(key).arrayBuffer()], { type: typeOf(key) });
      } catch (err) {
        if ((err as { code?: string }).code === "NoSuchKey") return null;
        throw err;
      }
    },
    async remove(key) {
      await client.delete(key);
    },
  };
}

const backend =
  env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
    ? bucketBackend({
        endpoint: env.S3_ENDPOINT,
        bucket: env.S3_BUCKET,
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      })
    : diskBackend(env.UPLOADS_DIR);

export const storage = {
  /** Where files go, for the startup log. */
  kind: env.S3_BUCKET ? `bucket ${env.S3_BUCKET}` : `folder ${resolve(env.UPLOADS_DIR)}`,

  /** Stores the file and returns its public URL. */
  async put(key: string, data: Uint8Array) {
    if (!SAFE_KEY.test(key)) throw new Error(`Invalid storage key: ${key}`);
    await backend.write(key, data, typeOf(key));
    return `${PUBLIC_UPLOADS_PREFIX}${key}`;
  },

  /** The file with its content type, or null for a missing file or a name we never generate. */
  async get(key: string): Promise<Blob | null> {
    if (!SAFE_KEY.test(key)) return null;
    return backend.read(key);
  },

  /** Deleting can fail without harm (an unused file is left behind), so errors are only logged. */
  async delete(key: string) {
    if (!SAFE_KEY.test(key)) return;
    await backend.remove(key).catch((err) => console.error("[storage] delete failed", key, err));
  },

  /** Storage key for one of our own public URLs, or null for external URLs (e.g. GitHub avatars). */
  keyFromUrl(url: string | null | undefined) {
    if (!url?.startsWith(PUBLIC_UPLOADS_PREFIX)) return null;
    const key = url.slice(PUBLIC_UPLOADS_PREFIX.length);
    return SAFE_KEY.test(key) ? key : null;
  },
};

/** Detect image type from magic bytes; never trust the client's Content-Type. */
export function sniffImageType(bytes: Uint8Array): "png" | "jpg" | "webp" | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return null;
}
