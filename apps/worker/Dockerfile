FROM oven/bun:1.2.15-alpine

WORKDIR /app

COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/worker/package.json ./apps/worker/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/fiber/package.json ./packages/fiber/package.json
COPY packages/pricing/package.json ./packages/pricing/package.json
COPY packages/providers/package.json ./packages/providers/package.json

RUN bun install --frozen-lockfile --production

COPY packages/db/src ./packages/db/src
COPY packages/db/drizzle ./packages/db/drizzle
COPY packages/fiber/src ./packages/fiber/src
COPY packages/pricing/src ./packages/pricing/src
COPY packages/providers/src ./packages/providers/src
COPY apps/worker/src ./apps/worker/src

USER bun

CMD ["bun", "apps/worker/src/index.ts"]
