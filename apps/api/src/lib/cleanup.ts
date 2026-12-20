import { lt } from "drizzle-orm";
import { db } from "../db";
import { session, verification } from "../db/schema";

/*
 * Deletes what has expired, as the privacy policy promises (apps/web/src/routes/privacy.tsx).
 * Better Auth only deletes an expired session or verification link when it's used again, so the rows of people who
 * never come back (with the session's IP address and browser) would otherwise stay forever.
 *
 * Every API process runs it: the deletes don't conflict, and a second run finds nothing to do.
 */

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export async function deleteExpired(now = new Date()) {
  const sessions = await db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id });
  const verifications = await db.delete(verification).where(lt(verification.expiresAt, now)).returning({ id: verification.id });
  return { sessions: sessions.length, verifications: verifications.length };
}

async function run() {
  try {
    const deleted = await deleteExpired();
    if (deleted.sessions || deleted.verifications) {
      console.log(`[cleanup] deleted ${deleted.sessions} expired sessions and ${deleted.verifications} expired verification links`);
    }
  } catch (err) {
    // A failed run only means the rows wait for the next one.
    console.error("[cleanup] failed", err);
  }
}

/** Once at startup, then every hour. Doesn't keep the process alive. */
export function startCleanup() {
  void run();
  setInterval(run, CLEANUP_INTERVAL_MS).unref();
}
