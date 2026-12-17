FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS api-build
COPY prisma ./prisma
COPY tsconfig.json tsconfig.backend.json ./
COPY apps/backend/src ./apps/backend/src
RUN npm run db:generate && npm run build:api \
    && cp -a node_modules/.prisma /tmp/client \
    && npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
    && rm -rf node_modules/.prisma && mv /tmp/client node_modules/.prisma

FROM base AS api
ENV NODE_ENV=production
COPY --from=api-build /app/package.json ./
COPY --from=api-build /app/node_modules ./node_modules
COPY --from=api-build /app/dist/backend ./dist/backend
USER node
EXPOSE 5085
CMD ["node","dist/backend/server.js"]

FROM deps AS web-build
COPY apps/frontend ./apps/frontend
ENV INSURECORE_API_ORIGIN=http://api:5085 INSURECORE_STANDALONE=1
RUN npm run build

FROM base AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3085
COPY --from=web-build /app/apps/frontend/.next/standalone ./
COPY --from=web-build /app/apps/frontend/.next/static ./apps/frontend/.next/static
USER node
EXPOSE 3085
CMD ["node","apps/frontend/server.js"]
