import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3000),

  /** Public origin of the app (where the browser loads the web app). The API is served under `${APP_URL}/api`. */
  APP_URL: z.url().default("http://localhost:5173"),

  DATABASE_URL: z.url(),

  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters (openssl rand -base64 32)"),

  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),

  /** Where uploaded files (avatars) are stored. Mount a volume here in production. */
  UPLOADS_DIR: z.string().default("./uploads"),

  /** When unset, emails are printed to the console instead of being sent. */
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("PlanitApp <onboarding@resend.dev>"),
});

const parsed = schema.safeParse(Bun.env);

if (!parsed.success) {
  console.error("Invalid environment variables:");
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
