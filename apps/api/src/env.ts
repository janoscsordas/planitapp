import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().default(3000),

    /** Public origin of the app (where the browser loads the web app). The API is served under `${APP_URL}/api`. */
    APP_URL: z.url().default("http://localhost:5173"),

    DATABASE_URL: z.url(),

    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters (openssl rand -base64 32)"),

    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),

    /** Where uploaded files (avatars) are stored when no bucket is set (S3_*). */
    UPLOADS_DIR: z.string().default("./uploads"),

    /**
     * An S3-compatible bucket for uploads, e.g. Cloudflare R2: https://<account id>.r2.cloudflarestorage.com.
     * All four or none; without them, files go to UPLOADS_DIR.
     */
    S3_ENDPOINT: z.url().or(z.literal("")).optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),

    /** The built web app (apps/web/dist) to serve next to the API. Set in the Docker image; in development Vite serves it. */
    WEB_DIR: z.string().optional(),

    /** When unset, emails are printed to the console instead of being sent. */
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default("PlanitApp <onboarding@resend.dev>"),
  })
  // The development fallbacks would fail quietly in production: emails only in the log means nobody can verify
  // their address and sign up.
  .superRefine((env, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });

    if (!env.GITHUB_CLIENT_ID !== !env.GITHUB_CLIENT_SECRET) {
      issue("GITHUB_CLIENT_SECRET", "Set both GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, or neither");
    }

    const s3 = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const;
    const missing = s3.filter((name) => !env[name]);
    if (missing.length > 0 && missing.length < s3.length) issue(missing[0]!, `Set all of ${s3.join(", ")}, or none`);

    if (env.NODE_ENV !== "production") return;
    if (!env.RESEND_API_KEY) issue("RESEND_API_KEY", "Required in production: without it emails are only printed to the log");
    if (/@resend\.dev>?\s*$/i.test(env.EMAIL_FROM)) {
      issue("EMAIL_FROM", "Use an address on your verified domain in production: resend.dev only delivers to your own Resend account");
    }
    if (new URL(env.APP_URL).protocol !== "https:") issue("APP_URL", "Must be an https address in production");
  });

const parsed = schema.safeParse(Bun.env);

if (!parsed.success) {
  console.error("Invalid environment variables:");
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
