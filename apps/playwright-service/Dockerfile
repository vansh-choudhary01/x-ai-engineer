FROM node:20-alpine AS base
WORKDIR /app
RUN npm install -g turbo

FROM base AS pruner
COPY . .
RUN turbo prune --scope=@xai/playwright-service --docker

FROM base AS installer
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/package-lock.json ./package-lock.json
RUN npm ci
RUN npx playwright install --with-deps chromium

FROM installer AS builder
COPY --from=pruner /app/out/full/ .
RUN npx prisma generate --schema=packages/shared/prisma/schema.prisma
RUN turbo run build --filter=@xai/playwright-service...

FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
# Install chromium deps for playwright
RUN apt-get update && apt-get install -y \
  libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 \
  libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
  libgbm1 libasound2 --no-install-recommends && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/apps/playwright-service/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
RUN npx playwright install chromium
CMD ["node", "dist/index.js"]
