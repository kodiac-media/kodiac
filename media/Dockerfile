FROM rust:1.100.1-slim-trixie AS build
WORKDIR /app
COPY rust-toolchain.toml Cargo.toml Cargo.lock ./
# Compiles the dependencies in their own layer, so that a code change doesn't rebuild them
RUN mkdir src && echo 'fn main() {}' > src/main.rs && cargo build --release --locked && rm -r src
COPY src src
RUN touch src/main.rs && cargo build --release --locked

FROM debian:trixie-slim
RUN apt-get update && apt-get install --yes --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/kodiac-media /usr/local/bin/
# A new volume takes over the owner of this folder
RUN install --directory --owner=nobody --group=nogroup /cache
ENV MEDIA_CACHE_PATH=/cache
# Without the compiled code of the last start, the first conversion with an NVIDIA GPU takes several seconds longer
ENV CUDA_CACHE_PATH=/cache/cuda
USER nobody
CMD ["kodiac-media"]
