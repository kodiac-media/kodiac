FROM rust:1.100.1-slim-trixie AS build
WORKDIR /app
COPY rust-toolchain.toml Cargo.toml Cargo.lock ./
# Compiles the dependencies in their own layer, so that a code change doesn't rebuild them
RUN mkdir src && echo 'fn main() {}' > src/main.rs && cargo build --release --locked && rm -r src
COPY src src
RUN touch src/main.rs && cargo build --release --locked

FROM debian:trixie-slim
# The drivers are for GPUs of AMD and Intel, the one for NVIDIA comes from the server. Only the non-free driver of Intel
# contains the encoder for all models. `pci.ids` contains the names of the GPUs.
RUN sed -i 's/^Components: main$/Components: main non-free/' /etc/apt/sources.list.d/debian.sources \
    && apt-get update \
    && apt-get install --yes --no-install-recommends ffmpeg intel-media-va-driver-non-free mesa-va-drivers pci.ids \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/kodiac-media /usr/local/bin/
# A new volume takes over the owner of this folder
RUN install --directory --owner=nobody --group=nogroup /cache
ENV MEDIA_CACHE_PATH=/cache
# Without the compiled code of the last start, the first conversion with an NVIDIA GPU takes several seconds longer
ENV CUDA_CACHE_PATH=/cache/cuda
USER nobody
CMD ["kodiac-media"]
