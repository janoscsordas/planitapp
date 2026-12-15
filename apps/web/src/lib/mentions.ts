import { MENTION_SIGNS, mentionToken, splitMentions, type Mention, type Message } from "@planit/shared";

/*
 * While writing, mentions look like they will in the message: "@Kovács Anna", "#Hírlevél". The editor is a plain
 * textarea, so it keeps a list of what was picked, and they become tokens when the message is sent.
 */

export const mentionText = ({ type, label }: Mention) => MENTION_SIGNS[type] + label;

export function toEditorText(message: Pick<Message, "body" | "mentions">): { text: string; picked: Mention[] } {
  const parts = splitMentions(message);
  return {
    text: parts.map((part) => (typeof part === "string" ? part : mentionText(part))).join(""),
    picked: parts.filter((part) => typeof part !== "string"),
  };
}

/**
 * A name can be followed by anything, because Hungarian suffixes are written together: "@Nagy Péternek". But when they
 * change the name itself ("@Kovács Annának"), it's only text.
 * When several picked ones have the same name, they're used in the order they were picked.
 */
export function toMessageBody(text: string, picked: Mention[]): { body: string; mentions: Mention[] } {
  const left = [...picked];
  const mentions: Mention[] = [];
  let body = "";
  let i = 0;
  while (i < text.length) {
    let found: Mention | undefined;
    if (text[i] === MENTION_SIGNS.user || text[i] === MENTION_SIGNS.task) {
      const matches = (m: Mention) => text.startsWith(mentionText(m), i) && m.label.length > (found?.label.length ?? 0);
      for (const m of left) if (matches(m)) found = m;
      // The same one again, for example copied inside the text.
      if (!found) for (const m of picked) if (matches(m)) found = m;
    }
    if (found) {
      body += mentionToken(found);
      i += mentionText(found).length;
      if (left.includes(found)) left.splice(left.indexOf(found), 1);
      if (!mentions.includes(found)) mentions.push(found);
    } else body += text[i++];
  }
  return { body: body.trim(), mentions };
}

/** The mention being typed right before the caret. */
export interface MentionQuery {
  type: Mention["type"];
  /** Where its sign is. */
  start: number;
  text: string;
}

export function findMentionQuery(text: string, caret: number, picked: Mention[]): MentionQuery | null {
  const match = /(?:^|[\s(])([@#])([^\n@#]{0,60})$/.exec(text.slice(0, caret));
  if (!match) return null;
  const [, sign, query] = match;
  const type = sign === MENTION_SIGNS.user ? "user" : "task";
  // Already picked, and the text goes on after it.
  if (picked.some((m) => m.type === type && query!.startsWith(m.label))) return null;
  return { type, start: caret - query!.length - 1, text: query! };
}

/** Ignores case and accents, so "kovacs" finds "Kovács". */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("hu");

/** Those where a word starts with the query come first. Otherwise keeps the order. */
export function searchByName<T>(items: T[], name: (item: T) => string, query: string, limit: number): T[] {
  const text = fold(query);
  const starts: T[] = [];
  const contains: T[] = [];
  for (const item of items) {
    const value = fold(name(item));
    if (value.startsWith(text) || value.includes(` ${text}`)) starts.push(item);
    else if (value.includes(text)) contains.push(item);
  }
  return [...starts, ...contains].slice(0, limit);
}
