#!/usr/bin/env bash
# Build the release binary, then the rpm (Fedora) and Arch packages into release/.
# Needs nfpm (https://nfpm.goreleaser.com) and cargo-about
# (https://github.com/EmbarkStudios/cargo-about).
set -euo pipefail
cd "$(dirname "$0")/.."

version="$(scripts/release-version.sh print)"

cargo build --release --locked -p bucky
# The binary holds every crate it depends on, and their licenses ask for their text to come with it.
cargo about generate --locked --fail --manifest-path crates/bucky/Cargo.toml --config packaging/about.toml \
  --output-file target/release/THIRD-PARTY-LICENSES.txt packaging/third-party-licenses.hbs
rm -rf release
mkdir -p release
# Both formats sort a prerelease before its release only when it is spelled their way:
# 1.2.3-beta.1 becomes 1.2.3~beta.1 for rpm and 1.2.3beta.1 for pacman.
PACKAGE_VERSION="${version/-/\~}" nfpm package --config packaging/nfpm.yaml --packager rpm --target release/
PACKAGE_VERSION="${version/-/}" nfpm package --config packaging/nfpm.yaml --packager archlinux --target release/
ls -l release
