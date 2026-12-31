# syntax=docker/dockerfile:1.7
# Build multi-stage Rust (édition 2024) pour le backend « Serre Aquaponique MyFarm Passion »

FROM rust:1-bookworm AS builder

WORKDIR /usr/src/serre-backend

COPY Cargo.toml Cargo.lock* ./
COPY migrations ./migrations
COPY src ./src

RUN cargo build --release --locked 2>/dev/null || cargo build --release \
  && mkdir -p /app/data /app/backups

FROM gcr.io/distroless/cc-debian12 AS runtime

WORKDIR /app

COPY --from=builder /usr/src/serre-backend/target/release/serre-backend /usr/local/bin/serre-backend
COPY --from=builder /app/data /app/data
COPY --from=builder /app/backups /app/backups

ENV BACKEND_HOST=0.0.0.0
ENV PORT=8080
ENV DATABASE_PATH=/app/data/serre.db
ENV BACKUP_DIR=/app/backups

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["/usr/local/bin/serre-backend", "healthcheck"]

ENTRYPOINT ["/usr/local/bin/serre-backend"]
CMD ["serve"]
