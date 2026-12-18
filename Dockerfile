# Ripple - one image serving the Express API and the built React client on port 8080.
# Base image pinned by digest (Node 24 LTS on Alpine). Dependabot proposes updates.
ARG NODE_IMAGE=node:24.24.0-alpine3.25@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4

# ---- deps: install exactly what package-lock.json pins (all workspaces, incl. dev tools for the build)
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --no-audit --no-fund

# ---- build: compile shared + server (tsc) and the client (Vite)
FROM deps AS build
COPY tsconfig.base.json ./
COPY shared shared
COPY server server
COPY client client
RUN npm run build

# ---- prod-deps: runtime dependencies only (client deps are bundled by Vite and are devDependencies)
FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev --no-audit --no-fund

# ---- runtime: minimal, non-root
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app
# CVE-2026-124747 (HIGH, busybox): the pinned base ships busybox 1.38.0-r9; the fix is 1.38.0-r12.
# No node:24 Alpine digest includes it yet (checked 2026-12-18), so upgrade just these packages.
# Remove this line once a base digest ships busybox >= 1.38.0-r12 (docs/DECISIONS.md).
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
# The package managers are not needed at runtime; removing them shrinks the image and its scan surface.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
           /usr/local/lib/node_modules/corepack /usr/local/bin/corepack \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
# Files stay root-owned (read-only for the app user).
COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json ./
COPY shared/package.json shared/
COPY --from=build /app/shared/dist shared/dist
COPY server/package.json server/
COPY server/drizzle server/drizzle
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist
USER node
EXPOSE 8080
CMD ["node", "server/dist/index.js"]
