# syntax=docker/dockerfile:1
# Normalize only release metadata so version bumps retain dependency layers.
FROM --platform=$BUILDPLATFORM node:22-slim AS manifests
WORKDIR /manifests
COPY package.json package-lock.json ./
COPY web/package.json web/package-lock.json ./web/
RUN node -e 'const fs=require("fs"); for(const dir of [".","web"]) for(const name of ["package.json","package-lock.json"]) {const path=dir+"/"+name; const data=JSON.parse(fs.readFileSync(path)); data.version="0.0.0"; if(data.packages?.[""]) data.packages[""].version="0.0.0"; fs.writeFileSync(path,JSON.stringify(data));}'

# TypeScript and browser/SSR output are architecture independent.
FROM --platform=$BUILDPLATFORM node:22-slim AS build-deps
WORKDIR /app
COPY --from=manifests /manifests/package*.json ./
RUN --mount=type=cache,id=vn-npm-build,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund

FROM build-deps AS build
COPY package.json ./
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM build-deps AS web-build
WORKDIR /app/web
COPY --from=manifests /manifests/web/package*.json ./
RUN --mount=type=cache,id=vn-npm-build,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY web ./
# Vite config and frontend modules import shared server helpers.
COPY src /app/src/
RUN npm run build

# Install production dependencies for the TARGET architecture (e.g. SQLite).
FROM node:22-slim AS production-deps
ARG TARGETARCH
WORKDIR /app
COPY --from=manifests /manifests/package*.json ./
RUN --mount=type=cache,id=vn-npm-runtime-${TARGETARCH},target=/root/.npm npm ci --omit=dev --prefer-offline --no-audit --no-fund
WORKDIR /app/web
COPY --from=manifests /manifests/web/package*.json ./
RUN --mount=type=cache,id=vn-npm-runtime-${TARGETARCH},target=/root/.npm npm ci --omit=dev --prefer-offline --no-audit --no-fund

FROM node:22-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=production-deps /app/web/node_modules ./web/node_modules
COPY package.json package-lock.json ./
COPY web/package.json ./web/package.json
COPY --from=build /app/dist ./dist
COPY --from=web-build /app/web/dist ./web/dist
COPY --from=web-build /app/web/dist-ssr ./web/dist-ssr

# Set by the release build; last so a new version reuses every cached layer.
# The store reports them at /healthz (see src/version.ts).
ARG APP_VERSION=""
ARG APP_COMMIT=""
LABEL org.opencontainers.image.title="vn-template-store" \
      org.opencontainers.image.source="https://github.com/cawcut/vn-template-store" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_COMMIT}"
ENV APP_VERSION=${APP_VERSION} \
    APP_COMMIT=${APP_COMMIT}

VOLUME ["/app/data"]
EXPOSE 3000
CMD ["node", "dist/server.js"]
