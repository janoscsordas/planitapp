import { mkdir, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "../env";

/**
 * Minimal local-disk file storage. Files are immutable (new name per upload) so they can be
 * cached forever. To move to S3/R2 later, keep this interface and swap the implementation
 * for Bun.s3.
 */
const root = resolve(env.UPLOADS_DIR);

/** Only names we generate: `<namespace>/<safe-name>.<ext>` */
const SAFE_KEY = /^[a-z]+\/[A-Za-z0-9_-]+\.(png|jpg|webp)$/;

export const PUBLIC_UPLOADS_PREFIX = "/api/uploads/";

export const storage = {
  async put(key: string, data: Blob | ArrayBuffer | Uint8Array) {
    if (!SAFE_KEY.test(key)) throw new Error(`Invalid storage key: ${key}`);
    const path = join(root, key);
    await mkdir(join(path, ".."), { recursive: true });
    await Bun.write(path, data);
    return `${PUBLIC_UPLOADS_PREFIX}${key}`;
  },

  get(key: string) {
    if (!SAFE_KEY.test(key)) return null;
    return Bun.file(join(root, key));
  },

  async delete(key: string) {
    if (!SAFE_KEY.test(key)) return;
    await unlink(join(root, key)).catch(() => {});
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
