#!/usr/bin/env bash
# Check release/: exactly one rpm and one Arch package, each holding the binary,
# desktop entry, icons and licenses, with a binary that reports the release
# version. Needs bsdtar (libarchive).
set -euo pipefail
cd "$(dirname "$0")/.."

fail() {
  echo "verify-package: $*" >&2
  exit 1
}

version="$(scripts/release-version.sh print)"
# Fedora 45, the oldest supported distribution, ships glibc 2.44; Arch and CachyOS roll ahead of it.
max_glibc=2.44
shopt -s nullglob
rpms=(release/*.rpm)
pkgs=(release/*.pkg.tar.zst)
[[ ${#rpms[@]} -eq 1 ]] || fail "expected one .rpm in release/, found ${#rpms[@]}"
[[ ${#pkgs[@]} -eq 1 ]] || fail "expected one .pkg.tar.zst in release/, found ${#pkgs[@]}"

required=(
  usr/bin/bucky
  usr/share/applications/dev.almeidx.bucky.desktop
  usr/share/icons/hicolor/512x512/apps/dev.almeidx.bucky.png
  usr/share/icons/hicolor/scalable/apps/dev.almeidx.bucky.svg
  usr/share/licenses/bucky/LICENSE
  usr/share/licenses/bucky/THIRD-PARTY-LICENSES.txt
)

check_contents() {
  local package="$1" listing="$2"
  for path in "${required[@]}"; do
    grep -Eqx "(\./|/)?$path" <<<"$listing" || fail "$package is missing $path"
  done
}

check_binary() {
  local package="$1" member="$2" tmp
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' RETURN
  bsdtar -xOf "$package" "$member" >"$tmp/bucky"
  chmod +x "$tmp/bucky"
  local reported
  reported="$("$tmp/bucky" --version)"
  [[ "$reported" == "bucky $version" ]] || fail "$package: binary reports '$reported', expected 'bucky $version'"
  # Packages must run on the oldest supported distribution, so the binary must be built
  # against an old enough glibc (CI builds on Ubuntu 26.04, glibc 2.43).
  local glibc
  glibc="$(grep -ao 'GLIBC_2\.[0-9]*' "$tmp/bucky" | sed 's/GLIBC_//' | sort -uV | tail -1)"
  [[ "$(printf '%s\n' "$glibc" "$max_glibc" | sort -V | tail -1)" == "$max_glibc" ]] ||
    fail "$package: binary needs glibc $glibc; build it against glibc $max_glibc or older"
  local missing
  missing="$(ldd "$tmp/bucky" | grep 'not found' || true)"
  [[ -z "$missing" ]] || fail "$package: unresolved libraries: $missing"
}

# The icons' license is not in their crate's metadata; packaging/about.toml adds it by checksum,
# and cargo-about leaves it out once the checksum is stale.
check_licenses() {
  local package="$1" member="$2"
  # Not grep -q: it stops reading at the first match, which fails bsdtar under pipefail.
  bsdtar -xOf "$package" "$member" | grep 'Lucide Icons and Contributors' >/dev/null ||
    fail "$package: THIRD-PARTY-LICENSES.txt lacks the Lucide license; update the checksums in packaging/about.toml"
}

rpm_listing="$(bsdtar -tf "${rpms[0]}")"
check_contents "${rpms[0]}" "$rpm_listing"
check_binary "${rpms[0]}" ./usr/bin/bucky
check_licenses "${rpms[0]}" ./usr/share/licenses/bucky/THIRD-PARTY-LICENSES.txt

pkg_listing="$(bsdtar -tf "${pkgs[0]}")"
check_contents "${pkgs[0]}" "$pkg_listing"
grep -qx ".PKGINFO" <<<"$pkg_listing" || fail "${pkgs[0]} has no .PKGINFO"
pkgver="$(bsdtar -xOf "${pkgs[0]}" .PKGINFO | sed -n 's/^pkgver = //p')"
[[ "$pkgver" == "${version/-/}-1" ]] || fail "${pkgs[0]} declares pkgver $pkgver, expected ${version/-/}-1"
[[ "${rpms[0]}" == "release/bucky-${version/-/\~}-1.x86_64.rpm" ]] || fail "unexpected rpm name ${rpms[0]}"
check_binary "${pkgs[0]}" usr/bin/bucky
check_licenses "${pkgs[0]}" usr/share/licenses/bucky/THIRD-PARTY-LICENSES.txt

if command -v desktop-file-validate >/dev/null; then
  desktop-file-validate packaging/dev.almeidx.bucky.desktop
fi

echo "verify-package: ${rpms[0]} and ${pkgs[0]} look right (version $version)"
