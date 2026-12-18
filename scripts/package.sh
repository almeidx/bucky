#!/usr/bin/env bash
# Build the release binary, then the rpm, deb and Arch packages around it into release/.
# Needs nfpm (https://nfpm.goreleaser.com).
set -euo pipefail
cd "$(dirname "$0")/.."

version="$(scripts/release-version.sh print)"

cargo build --release --locked -p bucky
rm -rf release
mkdir -p release
# Each format sorts a prerelease before its release only when it is spelled its way:
# 1.2.3-beta.1 becomes 1.2.3~beta.1 for rpm and deb, and 1.2.3beta.1 for pacman.
PACKAGE_VERSION="${version/-/\~}" nfpm package --config packaging/nfpm.yaml --packager rpm --target release/
PACKAGE_VERSION="${version/-/\~}" nfpm package --config packaging/nfpm.yaml --packager deb --target release/
PACKAGE_VERSION="${version/-/}" nfpm package --config packaging/nfpm.yaml --packager archlinux --target release/
ls -l release
