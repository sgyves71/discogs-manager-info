FROM node:24.18.0-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY e2e/package.json e2e/
COPY backend/prisma/schema.prisma backend/prisma/
RUN npm ci
COPY backend backend
COPY frontend frontend
COPY scripts/stage-safety.* scripts/
RUN npm run build

FROM node:24.18.0-bookworm-slim AS api
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/backend/package.json backend/
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/backend/prisma backend/prisma
COPY --from=build /app/backend/prisma schema
COPY --from=build /app/scripts scripts
COPY deploy/ubuntu/prepare.mjs prepare.mjs
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3100 DATABASE_URL=file:./dev.db
USER node
CMD ["node", "backend/dist/index.js"]

FROM caddy:2-alpine AS web
COPY --from=build /app/frontend/dist /srv
COPY deploy/ubuntu/Caddyfile /etc/caddy/Caddyfile
