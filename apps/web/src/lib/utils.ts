import { authErrors } from "./auth-errors";

export { cn } from "cn";

/** User-facing (Hungarian) message for anything thrown or returned by the API, the auth client or the browser. */
export function errorMessage(error: unknown, fallback = "Valami hiba történt"): string {
  if (!error || typeof error !== "object") return fallback;
  const { code, status, message } = error as { code?: unknown; status?: unknown; message?: unknown };
  if (typeof code === "string" && Object.hasOwn(authErrors, code)) return authErrors[code]!;
  if (status === 429) return "Túl sok próbálkozás. Várj egy kicsit, és próbáld újra.";
  if (error instanceof TypeError) return "Nem sikerült elérni a szervert"; // what fetch() throws when offline
  // Our own errors are already in Hungarian; Better Auth's messages are English, so those get the fallback.
  const ours = error instanceof Error || code === "OWNS_ORGANIZATIONS";
  return ours && typeof message === "string" && message ? message : fallback;
}
