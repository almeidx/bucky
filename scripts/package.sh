#!/usr/bin/env bash
# Build the release binary, then the rpm (Fedora) and Arch packages into release/.
# Needs nfpm (https://nfpm.goreleaser.com).
set -euo pipefail
cd "$(dirname "$0")/.."

version="$(scripts/release-version.sh print)"

cargo build --release --locked -p bucky
rm -rf release
mkdir -p release
# Both formats sort a prerelease before its release only when it is spelled their way:
# 1.2.3-beta.1 becomes 1.2.3~beta.1 for rpm and 1.2.3beta.1 for pacman.
PACKAGE_VERSION="${version/-/\~}" nfpm package --config packaging/nfpm.yaml --packager rpm --target release/
PACKAGE_VERSION="${version/-/}" nfpm package --config packaging/nfpm.yaml --packager archlinux --target release/
ls -l release
