import { createAuthClient } from "better-auth/react";
import { organizationClient, usernameClient } from "better-auth/client/plugins";

// No baseURL: the API is served from the same origin under /api.
export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [organizationClient(), usernameClient()],
});

export type Session = typeof authClient.$Infer.Session;
