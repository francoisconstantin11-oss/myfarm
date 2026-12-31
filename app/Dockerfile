# syntax=docker/dockerfile:1.7
# Build multi-stage (Next.js export statique + serveur HTTP Rust distroless)
# pour le frontend « Serre Aquaponique MyFarm Passion »

FROM node:22-slim AS web-deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-slim AS web-builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=web-deps /app/node_modules ./node_modules
COPY package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs ./
COPY public ./public
COPY src ./src

RUN npm run build

FROM rust:1-bookworm AS server-builder
WORKDIR /usr/src/serre-frontend

COPY server/Cargo.toml server/Cargo.lock* ./
COPY server/src ./src

RUN cargo build --release --locked 2>/dev/null || cargo build --release

FROM gcr.io/distroless/cc-debian12:nonroot AS runtime
WORKDIR /app

COPY --from=server-builder /usr/src/serre-frontend/target/release/serre-frontend /usr/local/bin/serre-frontend
COPY --from=web-builder /app/out /app/static

ENV FRONTEND_HOST=0.0.0.0
ENV PORT=3000
ENV STATIC_DIR=/app/static
ENV BACKEND_URL=http://serre-backend:8080

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["/usr/local/bin/serre-frontend", "healthcheck"]

ENTRYPOINT ["/usr/local/bin/serre-frontend"]
CMD ["serve"]
