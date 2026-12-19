/*
 * Kept apart from account-settings-dialog.tsx, which is loaded only when it's first opened:
 * the root route needs these on every page to read the `settings` search param.
 */

export const SETTINGS_SECTIONS = ["profile", "email", "password", "connections", "delete"] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const isSettingsSection = (value: unknown): value is SettingsSection => SETTINGS_SECTIONS.includes(value as SettingsSection);
