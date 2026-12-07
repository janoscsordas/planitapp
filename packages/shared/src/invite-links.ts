import { z } from "zod";
import { INVITABLE_ROLES } from "./auth";

export const INVITE_LINK_EXPIRY_OPTIONS = [
  { value: "1", label: "1 nap" },
  { value: "7", label: "7 nap" },
  { value: "30", label: "30 nap" },
  { value: "never", label: "Soha" },
] as const;

export const INVITE_LINK_MAX_USES_OPTIONS = [
  { value: "unlimited", label: "Korlátlan" },
  { value: "1", label: "1 használat" },
  { value: "5", label: "5 használat" },
  { value: "10", label: "10 használat" },
  { value: "25", label: "25 használat" },
  { value: "100", label: "100 használat" },
] as const;

export const createInviteLinkSchema = z.object({
  role: z.enum(INVITABLE_ROLES),
  /** Days until expiry, or null for no expiry. */
  expiresInDays: z.number().int().min(1).max(365).nullable(),
  /** Null for unlimited. */
  maxUses: z.number().int().min(1).max(1000).nullable(),
});
export type CreateInviteLinkInput = z.infer<typeof createInviteLinkSchema>;

export const INVITE_LINK_ERRORS = {
  not_found: "Ez a meghívólink nem létezik.",
  revoked: "Ezt a meghívólinket visszavonták.",
  expired: "Ez a meghívólink lejárt.",
  used_up: "Ez a meghívólink elérte a felhasználási korlátját.",
} as const;
export type InviteLinkError = keyof typeof INVITE_LINK_ERRORS;

/** Accepts a full link (https://planitapp.hu/join/abc), a path (/join/abc) or a bare token. */
export function parseInviteToken(input: string): string | null {
  const value = input.trim();
  const match = value.match(/(?:\/join\/)?([A-Za-z0-9_-]{16,64})\/?$/);
  return match?.[1] ?? null;
}
