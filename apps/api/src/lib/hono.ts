import { Hono } from "hono";
import type { AuthVariables, OrgVariables } from "../middleware/auth";

/** Router for routes that run after `sessionMiddleware`. */
export const createRouter = () => new Hono<{ Variables: AuthVariables }>();
/** Router whose routes all use `requireOrg`. */
export const createOrgRouter = () => new Hono<{ Variables: OrgVariables }>();
