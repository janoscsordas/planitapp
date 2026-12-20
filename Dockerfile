# One image for the whole app: the API, which also serves the built web app (WEB_DIR), so a single container answers
# everything on the domain. Migrations run before the API starts.

ARG BUN_VERSION=1.4.4

# ---- Build the web app
FROM oven/bun:${BUN_VERSION} AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN bun install --frozen-lockfile
COPY . .
RUN bun --filter '@planit/web' build

# ---- Only what the API needs to run
FROM oven/bun:${BUN_VERSION} AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN bun install --frozen-lockfile --production --filter '@planit/api'

# ---- Runtime
FROM oven/bun:${BUN_VERSION}-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIR=/app/apps/web/dist \
    UPLOADS_DIR=/data/uploads

COPY package.json ./
COPY packages/shared ./packages/shared
# Bun links each workspace's packages from its own node_modules into the shared store in the root one.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY apps/api/package.json apps/api/tsconfig.json ./apps/api/
COPY apps/api/src ./apps/api/src
COPY apps/api/scripts ./apps/api/scripts
COPY apps/api/drizzle ./apps/api/drizzle
COPY --from=build /app/apps/web/dist ./apps/web/dist

# Avatars go to the bucket when S3_* is set (Cloudflare R2). Without it they're written here: mount a volume then.
RUN mkdir -p /data/uploads && chown -R bun:bun /data
USER bun

EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "fetch('http://localhost:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

WORKDIR /app/apps/api
# exec: the API gets SIGTERM directly and shuts down cleanly (closes sockets and the database).
CMD ["sh", "-c", "bun src/db/migrate.ts && exec bun src/index.ts"]
