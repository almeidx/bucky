#!/usr/bin/env bash
# Install the pinned cargo-about release into /usr/local/bin (CI).
set -euo pipefail
version=0.9.3
sha256=3ad1e94ea1e63d69d1961f4fb15ccbbe9575d906111f96d2cb4dce6df48f71b4
name="cargo-about-${version}-x86_64-unknown-linux-musl"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl -fsSL -o "$tmp/cargo-about.tar.gz" \
  "https://github.com/EmbarkStudios/cargo-about/releases/download/${version}/${name}.tar.gz"
echo "${sha256}  $tmp/cargo-about.tar.gz" | sha256sum --check --quiet
sudo tar -xzf "$tmp/cargo-about.tar.gz" -C /usr/local/bin --strip-components=1 "${name}/cargo-about"
cargo-about --version >/dev/null
