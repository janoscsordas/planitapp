import { useEffect, useState } from "react";
import { usernameSchema } from "@planit/shared";
import { authClient } from "./auth-client";

export type UsernameStatus = "idle" | "checking" | "available" | "taken" | "invalid";

/** Debounced live availability check. `current` (the user's own username) counts as available. */
export function useUsernameCheck(value: string, current?: string | null) {
  const [status, setStatus] = useState<UsernameStatus>("idle");
  const [message, setMessage] = useState<string | undefined>();

  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      setStatus("idle");
      setMessage(undefined);
      return;
    }
    const parsed = usernameSchema.safeParse(trimmed);
    if (!parsed.success) {
      setStatus("invalid");
      setMessage(parsed.error.issues[0]?.message);
      return;
    }
    if (current && trimmed.toLowerCase() === current.toLowerCase()) {
      setStatus("available");
      setMessage(undefined);
      return;
    }

    setStatus("checking");
    setMessage(undefined);
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { data } = await authClient.isUsernameAvailable({ username: trimmed });
      if (cancelled) return;
      setStatus(data?.available ? "available" : "taken");
      setMessage(data?.available ? undefined : "Ez a felhasználónév már foglalt");
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, current]);

  return { status, message };
}
