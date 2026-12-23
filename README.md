# PlanitApp

Realtime task management for small and medium teams. Production: <https://planitapp.hu>

## Stack

| Layer    | Tech                                                                   |
| -------- | ---------------------------------------------------------------------- |
| Runtime  | Bun (workspaces, runtime, `Bun.SQL`)                                   |
| API      | Hono, Better Auth (email/password, GitHub, organizations), Drizzle ORM |
| Database | PostgreSQL                                                             |
| Email    | Resend (printed to the console when no API key is set)                 |
| Web      | React, Vite, TanStack Router + Query, Tailwind CSS v4                  |
| Shared   | Zod schemas and constants used by both sides (`@planit/shared`)        |

```
apps/api         Hono API on Bun, mounted at /api (Better Auth at /api/auth)
apps/web         React SPA
packages/shared  Zod schemas, roles, helpers
```

The browser only ever talks to one origin. In development Vite proxies `/api` to the API on
port 3000; in production the API also serves the built web app (`WEB_DIR`, `apps/api/src/web.ts`). Auth cookies are
therefore first-party and there is no CORS to configure.

### Finding your way around

Start from the URL: the file in `apps/web/src/routes` with the same name is the page, and the rest follows from its
imports. Tasks goes through every layer, so it's a good one to read first:

| What                      | Where                                    |
| ------------------------- | ---------------------------------------- |
| Page (`/<slug>/tasks`)    | `apps/web/src/routes/$orgSlug/tasks.tsx` |
| Its components            | `apps/web/src/components/tasks/`         |
| Loading and saving        | `apps/web/src/lib/tasks.ts`              |
| Types and validation      | `packages/shared/src/tasks.ts`           |
| API endpoints             | `apps/api/src/routes/tasks.ts`           |
| Database table            | `apps/api/src/db/schema/tasks.ts`        |

`apps/web/src/components` has a folder for each feature. Loose files are used across features, and `ui/` holds the
shadcn components.

## Getting started

```sh
bun install
cp apps/api/.env.example apps/api/.env   # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
bun db:up                                # Postgres in Docker (skip if you run your own; set DATABASE_URL)
bun db:migrate
bun dev                                  # web on http://localhost:5173, API on :3000
```

Without `RESEND_API_KEY`, every email (verification, reset links, invitations, …) is printed
to the API's console, so you can click the links locally.

### GitHub OAuth

Create an OAuth app at <https://github.com/settings/developers>:

- Homepage URL: `http://localhost:5173`
- Authorization callback URL: `http://localhost:5173/api/auth/callback/github`

For production, create a second OAuth app with the callback URL
`https://planitapp.hu/api/auth/callback/github` (GitHub allows one callback URL per app).

Put the client ID and secret into `apps/api/.env`. The GitHub button reports an error until both are set.

### Resend

Set `RESEND_API_KEY` and an `EMAIL_FROM` address on a domain you have verified in Resend.
The default `onboarding@resend.dev` sender only delivers to your own Resend account email.
For production, verify `planitapp.hu` in Resend and send from e.g. `PlanitApp <noreply@planitapp.hu>`.

## Auth features

- Email/password sign-up with required email verification (auto sign-in after verifying)
- Sign in with GitHub, plus linking/unlinking GitHub from account settings (accounts with the same email are linked)
- Forgot/reset password (revokes all sessions, then sends a "password changed" notice)
- GitHub-only users can add a password through the reset email
- Change email (approve from the old address, then verify the new one)
- Change password (signs out other devices)
- Delete account with email confirmation (blocked while the user owns projects)
- Sign-up with an existing email returns the normal response and emails the account owner instead (no account enumeration)
- Account setup after verification (`/welcome`): name, username, avatar. GitHub sign-ups get
  their GitHub username when it's free and skip this step
- Sign in with email or username
- Avatars: photos up to 10 MB are cropped/resized to 256px in the browser (uploads up to 512 KB), validated by file signature, stored in the R2 bucket (`S3_*`) or
  under `UPLOADS_DIR` (`apps/api/src/lib/storage.ts`)
- Onboarding: choose between joining a team (live list of pending invitations, or paste an invite link)
  and creating a project
- Landing page (`/`, signed out only): a working demo of the task board on sample data (`apps/web/src/components/landing`)
- Projects page (`/projects`): everything the user owns or belongs to, pending invitations, create or join
- Account settings open as a dialog from the user menu on any page (`?settings=profile`)
- Free tier: a user can own up to 3 projects (`FREE_ORGANIZATION_LIMIT`); memberships don't count. A project can have up to
  8 members, its owner included (`FREE_MEMBER_LIMIT`): Better Auth refuses joins over it (invitations and invite links),
  and email invitations when members and pending invitations together would go over it
- Each project lives at its slug: `/<slug>`, `/<slug>/tasks`, `/<slug>/members`, … New top-level routes must be
  added to `RESERVED_SLUGS` (`packages/shared/src/auth.ts`), so no project can take them
- Projects: create, switch, rename, delete, leave. The UI and URLs say "project"; in code, the API and the database
  they are still `organization`, the name Better Auth's plugin uses
- Members: invite by email (admin/member), resend or cancel invitations, change roles, remove members
- Invite links (`/join/<token>`): role, expiry and usage limit; copy and revoke. Only owners can create admin links

## Production

### Deploying with Coolify

The `Dockerfile` builds one image with everything: the API, which also serves the built web app, so a single container
answers the whole domain. When it starts, it applies the migrations, then starts the API on port 3000.

1. Create a **PostgreSQL** resource in Coolify. Turn on its scheduled backups, sent to S3-compatible storage outside
   the VPS (for example Backblaze B2 or Cloudflare R2). Restore one once to check that they work.
2. Create an **Application** from this repository with the **Dockerfile** build pack. Port: `3000`. Domain:
   `https://planitapp.hu`.
3. Uploads (avatars) go to a **Cloudflare R2** bucket, so the server keeps no files. In Cloudflare: create a bucket
   (it stays private: files are served through the API), then an R2 API token with *Object Read & Write* on that
   bucket only.
4. Set the environment variables:
   - `DATABASE_URL` (the Postgres resource's internal URL), `BETTER_AUTH_SECRET`, `APP_URL=https://planitapp.hu`
   - `RESEND_API_KEY`, `EMAIL_FROM`
   - `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` for GitHub sign-in
   - `S3_ENDPOINT=https://<account id>.r2.cloudflarestorage.com`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
     `S3_SECRET_ACCESS_KEY` (from the R2 token)

   `NODE_ENV`, `PORT`, `WEB_DIR` and `UPLOADS_DIR` are set by the image. The log says where uploads go when the API
   starts (`Uploads are stored in bucket …`). Without the `S3_*` settings they're written to `/data/uploads` in the
   container instead, which then needs a persistent volume.
5. The image has a health check on `/api/health`, so Coolify only switches to a new deployment once it's up.

Run one container: rate limits and realtime events are kept in memory (see below and [Realtime](#realtime)).

Moving from a server that kept avatars on disk: copy them into the bucket once, with the `S3_*` settings above and
`UPLOADS_DIR` pointing at the old folder: `cd apps/api && bun scripts/copy-uploads-to-bucket.ts`. Files already in the
bucket are skipped, and nothing is deleted.

### Settings and limits

With `NODE_ENV=production` the API refuses to start unless `RESEND_API_KEY` is set, `EMAIL_FROM` is on your own
domain (not `resend.dev`) and `APP_URL` is https (`apps/api/src/env.ts`). The development fallbacks would otherwise
fail quietly: emails printed to the log mean nobody can verify their address.

Rate limits are on in production only, and are counted in memory per process:

- `/api/auth/*`: Better Auth's own limiter, per client address (`rateLimit` in `apps/api/src/auth.ts`). Its built-in
  rules cover sign-in, sign-up and password reset; the custom ones cover the other endpoints that send emails.
- Everything else under `/api`: `rateLimit()` from `apps/api/src/lib/rate-limit.ts`, per signed-in user (or per address),
  set up in `apps/api/src/index.ts`. Use it on a single route for something costly, like the avatar upload.

Both take the client address from `X-Forwarded-For` (`apps/api/src/lib/client-ip.ts`): the last address in it that
isn't one of our own proxies on a private network, which is the one Coolify's proxy (Traefik) saw. Whatever the client
writes into the header itself comes before that and is never used. Behind Cloudflare it would be Cloudflare's address
instead: then `CF-Connecting-IP` has to be read there.

CI (`.github/workflows/ci.yml`) builds, typechecks and runs the API tests against Postgres on every pull request,
and checks that the Docker image builds.

## Privacy policy and terms

`/privacy` (adatvédelmi tájékoztató) and `/terms` (ÁSZF, with the impresszum at `/terms#impresszum`) are public pages.
Who runs the service, where it's hosted and how long logs and backups are kept are all in `apps/web/src/lib/legal.ts`;
values still in `[brackets]` show highlighted on the pages. The operator is a private person, so there are no company details. The privacy policy describes what the app actually stores
and for how long: when that changes, update `apps/web/src/routes/privacy.tsx` with it.
The cookie notice on the landing and auth pages (`apps/web/src/components/cookie-notice.tsx`) only informs: there are no
cookies that need consent. Adding analytics or ads would mean asking for it first.
Expired sessions and verification links are deleted every hour by `apps/api/src/lib/cleanup.ts`, as the policy says.

## Scripts

| Command            | What it does                                             |
| ------------------ | -------------------------------------------------------- |
| `bun dev`          | Run API and web in watch mode                            |
| `bun typecheck`    | Typecheck every workspace                                |
| `bun run test`     | Run the API tests (needs `bun db:up`)                    |
| `bun db:up`        | Start the local Postgres container                       |
| `bun db:generate`  | Generate a SQL migration from the Drizzle schema         |
| `bun db:migrate`   | Apply migrations                                         |
| `bun db:studio`    | Open Drizzle Studio                                      |

After changing Better Auth plugins or options that affect the schema, regenerate the
auth tables with `bun --filter @planit/api auth:generate`, then `bun db:generate`.

## Adding tenant-scoped API routes

Use the `requireOrg` middleware (`apps/api/src/middleware/auth.ts`). It checks that the user
is a member of the organization (the `X-Organization-Id` header, or else the session's active one) and exposes `organizationId` and `role`.
Filter every query by `organizationId`. `apps/api/src/routes/invite-links.ts` is a complete example.

The access tests (`apps/api/test/access.test.ts`) request every registered route as an outsider and fail if one
isn't refused. A route that really is open to everyone, or to every signed-in user, has to be listed there.
They run against a database of their own (`planit_test`), which is recreated each time.

Chain new routers onto `routes` in `apps/api/src/index.ts`, and they appear on the typed client
in the web app (`api` from `apps/web/src/lib/api.ts`, built on Hono RPC). Wrap calls in
`unwrap(...)` to get the typed success body or an `ApiError`.

## Chat

Each project has one chat room (`apps/web/src/components/chat`). Mentions are stored in the text as `<@userId>` and
`<#taskId>`, next to a `mentions` list with the names at the time, so they can still be shown after the person or the task
is gone (`packages/shared/src/messages.ts`). `message_read` has how far each member has read, for the unread badge.
Everyone can have one reaction on each message (`message_reaction`).
The list is virtualized with TanStack Virtual (`message-list.tsx`): only the messages around the screen are in the page, and
older ones are loaded 50 at a time (`MESSAGES_PAGE_SIZE`) while scrolling up.
The emoji picker's Hungarian names come with the app (`apps/web/src/lib/emoji.ts`), not from a CDN.

The title in the top bar is set by each page with `<PageHeader>` (`apps/web/src/components/page-header.tsx`).

## Notifications

The bell in the top bar lists what's aimed at the user in the current project: mentions, being assigned, and their tasks (assigned or
created) being finished, reopened or getting another due date. Nobody is notified of their own actions, and there are no emails.
They're created in `apps/api/src/lib/notifications.ts`, in the transaction of what they're about, then `announce()` tells the
members concerned after the commit. Types are in `packages/shared/src/notifications.ts`.

## Realtime

Each signed-in tab holds one WebSocket to `/api/ws?organizationId=…`, subscribed to that organization.
It only carries server-to-client events (`packages/shared/src/realtime.ts`); all writes go through HTTP.

To make a feature live: add an event type there, call `publish(organizationId, event)`
(`apps/api/src/realtime/hub.ts`) after the change is committed, and handle it in `apps/web/src/lib/realtime.ts`.
`publishTo(memberId, event)` is for what only one member should get.

Sockets are closed when the user signs out, leaves or is removed. Broadcasting is in-memory, so running
more than one API process would need a shared channel such as Redis or Postgres `LISTEN/NOTIFY`.
