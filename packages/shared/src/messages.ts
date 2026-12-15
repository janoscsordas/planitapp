import { z } from "zod";

/** Counts what's stored, where every mention is a token (see below). */
export const MESSAGE_MAX_LENGTH = 4000;
/** Messages per request, newest first. */
export const MESSAGES_PAGE_SIZE = 50;

/** People are mentioned by USER id (not member id), so it still works when somebody leaves and comes back. */
export interface Mention {
  type: "user" | "task";
  id: string;
  /** Their name or its title when the message was saved, for when they're gone. */
  label: string;
}

/** A chat message as sent over HTTP and WebSocket. */
export interface Message {
  id: string;
  /** Ascending, in the order of sending. */
  seq: number;
  /** Null when the account was deleted. */
  author: { id: string; name: string; image: string | null } | null;
  /** Plain text with mentions as `<@userId>` and `<#taskId>`. Only those listed in `mentions` count, the rest is text. */
  body: string;
  mentions: Mention[];
  createdAt: string;
  editedAt: string | null;
}

export const MENTION_SIGNS = { user: "@", task: "#" } as const;

const TOKEN = /<([@#])([\w-]{1,64})>/g;

export const mentionToken = ({ type, id }: Pick<Mention, "type" | "id">) => `<${MENTION_SIGNS[type]}${id}>`;

/** The ids a text mentions, before checking that they exist. */
export function mentionedIds(body: string): { user: string[]; task: string[] } {
  const ids = { user: new Set<string>(), task: new Set<string>() };
  for (const [, sign, id] of body.matchAll(TOKEN)) ids[sign === "@" ? "user" : "task"].add(id!);
  return { user: [...ids.user], task: [...ids.task] };
}

/** Splits a message into text and mentions, in order. */
export function splitMentions({ body, mentions }: Pick<Message, "body" | "mentions">): (string | Mention)[] {
  const parts: (string | Mention)[] = [];
  let end = 0;
  for (const match of body.matchAll(TOKEN)) {
    const mention = mentions.find((m) => mentionToken(m) === match[0]);
    if (!mention) continue;
    if (match.index > end) parts.push(body.slice(end, match.index));
    parts.push(mention);
    end = match.index + match[0].length;
  }
  if (end < body.length) parts.push(body.slice(end));
  return parts;
}

const body = z.string().trim().min(1, "Írj be egy üzenetet").max(MESSAGE_MAX_LENGTH, "Az üzenet túl hosszú");

/** The client picks the id, so sending the same message again can't duplicate it. */
export const sendMessageSchema = z.object({ id: z.uuid(), body });
export const editMessageSchema = z.object({ body });
/** `before` is the `seq` of the oldest message already loaded. */
export const listMessagesSchema = z.object({ before: z.coerce.number().int().positive().optional() });
export const readMessagesSchema = z.object({ seq: z.number().int().nonnegative() });
