import { hc, type ClientResponse } from "hono/client";
import type { AppType } from "@planit/api/app-type";

/** Typed client for our own API routes (`/api/*`). Auth endpoints go through `authClient` instead. */
export const api = hc<AppType>(window.location.origin).api;

/** Names the organization a request is about. Pass it to every organization-scoped route. */
export const inOrg = (organizationId: string) => ({ headers: { "X-Organization-Id": organizationId } });

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Body type of the 200/201 variants of a (union of) Hono client responses. */
type SuccessBody<R> = R extends ClientResponse<infer Body, infer Status, "json">
  ? 200 extends Status
    ? Body
    : 201 extends Status
      ? Body
      : never
  : never;

/** Unwraps a Hono client response: returns the success body, or throws ApiError with the server's message. */
export async function unwrap<R extends ClientResponse<unknown, number, "json">>(request: Promise<R>): Promise<SuccessBody<R>> {
  const res = await request;
  const body = (await res.json().catch(() => ({}))) as { error?: unknown; code?: string };
  if (!res.ok) {
    // Validation failures carry an object instead of a message.
    const message = typeof body.error === "string" ? body.error : `A kérés nem sikerült (${res.status})`;
    throw new ApiError(message, res.status, body.code);
  };
  return body as SuccessBody<R>;
}
