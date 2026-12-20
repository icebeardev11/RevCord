# Multi-stage production Docker build for RevCord Rust Backend
FROM rust:1.83-slim AS builder

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config libssl-dev ca-certificates && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml ./
RUN mkdir src && echo "fn main() {}" > src/main.rs && cargo build --release && rm -rf src

COPY src ./src
RUN touch src/main.rs && cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /app/target/release/revcord-backend /usr/local/bin/revcord-backend

ENV HOST=0.0.0.0
ENV PORT=8080
ENV RUST_LOG=revcord_backend=info,tower_http=info

EXPOSE 8080
CMD ["revcord-backend"]
