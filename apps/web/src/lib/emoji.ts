import type { EmojiDataResolver } from "frimousse";

/** Newer ones are still missing from many devices, which would show an empty box. */
const MAX_VERSION = 15;

const SKIN_TONES = ["light", "medium-light", "medium", "medium-dark", "dark"] as const;

/** The Hungarian emoji names, loaded on first use from our own server. By default the picker gets them from a CDN. */
export const loadEmojis: EmojiDataResolver = async (locale) => {
  const [{ default: emojis }, { default: messages }] = await Promise.all([
    import("emojibase-data/hu/data.json"),
    import("emojibase-data/hu/messages.json"),
  ]);
  const flags = messages.subgroups.find((s) => s.key === "country-flag")?.order;
  const hasFlags = !navigator.userAgent.includes("Windows"); // shows two letters instead

  return {
    locale,
    categories: messages.groups.filter((g) => g.key !== "component").map((g) => ({ index: g.order, label: g.message })),
    skinTones: Object.fromEntries(messages.skinTones.map((t) => [t.key, t.message])) as Record<(typeof SKIN_TONES)[number], string>,
    emojis: emojis.flatMap((e) => {
      if (e.group === undefined || e.version > MAX_VERSION || (e.subgroup === flags && !hasFlags)) return [];
      return { emoji: e.emoji, category: e.group, version: e.version, label: e.label, tags: e.tags ?? [] };
    }),
  };
};

const ONLY_EMOJIS = /^(?=.*[\p{Extended_Pictographic}\p{Regional_Indicator}])[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}‍️\s]+$/u;
const MAX_BIG_EMOJIS = 6;

/** Whether the text is just a few emojis, which are shown big. */
export function isOnlyEmojis(text: string): boolean {
  return text.length < 100 && ONLY_EMOJIS.test(text) && [...new Intl.Segmenter().segment(text.replace(/\s/g, ""))].length <= MAX_BIG_EMOJIS;
}
