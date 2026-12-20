/*
 * Copies the uploads from UPLOADS_DIR into the bucket (S3_*), for moving an existing server's avatars to R2.
 * Safe to run again: files already in the bucket are skipped. Nothing is deleted.
 *
 *   cd apps/api && UPLOADS_DIR=/path/to/uploads S3_ENDPOINT=… S3_BUCKET=… S3_ACCESS_KEY_ID=… S3_SECRET_ACCESS_KEY=… \
 *     bun scripts/copy-uploads-to-bucket.ts
 */
import { Glob } from "bun";
import { join, resolve } from "node:path";
import { env } from "../src/env";
import { storage } from "../src/lib/storage";

if (!env.S3_BUCKET) {
  console.error("Set S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY to say where to copy to.");
  process.exit(1);
}

const root = resolve(env.UPLOADS_DIR);
let copied = 0;
let skipped = 0;
for await (const key of new Glob("*/*").scan(root)) {
  if (!storage.keyFromUrl(`/api/uploads/${key}`)) {
    console.warn(`not ours, left out: ${key}`);
    continue;
  }
  if (await storage.get(key)) {
    skipped++;
    continue;
  }
  await storage.put(key, new Uint8Array(await Bun.file(join(root, key)).arrayBuffer()));
  copied++;
}
console.log(`Copied ${copied} files from ${root} to ${storage.kind}; ${skipped} were already there.`);
