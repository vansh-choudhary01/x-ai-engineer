FROM node:20-alpine AS base
WORKDIR /app
RUN npm install -g turbo

FROM base AS pruner
COPY . .
RUN turbo prune --scope=@xai/publisher-service --docker

FROM base AS installer
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/package-lock.json ./package-lock.json
RUN npm ci
RUN npx playwright install --with-deps chromium

FROM installer AS builder
COPY --from=pruner /app/out/full/ .
RUN npx prisma generate --schema=packages/shared/prisma/schema.prisma
RUN turbo run build --filter=@xai/publisher-service...

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN npx playwright install --with-deps chromium
COPY --from=builder /app/apps/publisher-service/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
CMD ["node", "dist/index.js"]
