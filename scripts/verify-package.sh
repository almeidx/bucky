#!/usr/bin/env bash
# Check release/: exactly one rpm, one deb and one Arch package, each holding the
# binary, desktop entry, icons and license, with a binary that reports the
# release version. Needs bsdtar (libarchive).
set -euo pipefail
cd "$(dirname "$0")/.."

fail() {
  echo "verify-package: $*" >&2
  exit 1
}

version="$(scripts/release-version.sh print)"
# RHEL 10 and Ubuntu 24.04, the oldest supported distributions, ship glibc 2.39; Debian 13, Arch and
# CachyOS are ahead of them. packaging/nfpm.yaml names the same version as a dependency.
max_glibc=2.39
shopt -s nullglob
rpms=(release/*.rpm)
debs=(release/*.deb)
pkgs=(release/*.pkg.tar.zst)
[[ ${#rpms[@]} -eq 1 ]] || fail "expected one .rpm in release/, found ${#rpms[@]}"
[[ ${#debs[@]} -eq 1 ]] || fail "expected one .deb in release/, found ${#debs[@]}"
[[ ${#pkgs[@]} -eq 1 ]] || fail "expected one .pkg.tar.zst in release/, found ${#pkgs[@]}"

required=(
  usr/bin/bucky
  usr/share/applications/dev.almeidx.bucky.desktop
  usr/share/icons/hicolor/512x512/apps/dev.almeidx.bucky.png
  usr/share/icons/hicolor/scalable/apps/dev.almeidx.bucky.svg
  usr/share/licenses/bucky/LICENSE
)

# bsdtar reads an rpm or a pacman package as it is; a .deb is an ar archive around data.tar.
payload() {
  case "$1" in
    *.deb) bsdtar -xOf "$1" 'data.tar*' ;;
    *) cat "$1" ;;
  esac
}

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
  payload "$package" | bsdtar -xOf - "$member" >"$tmp/bucky"
  chmod +x "$tmp/bucky"
  local reported
  reported="$("$tmp/bucky" --version)"
  [[ "$reported" == "bucky $version" ]] || fail "$package: binary reports '$reported', expected 'bucky $version'"
  # Packages must run on the oldest supported distribution, so the binary must be built
  # against an old enough glibc (CI builds on Ubuntu 24.04, glibc 2.39).
  local glibc
  glibc="$(grep -ao 'GLIBC_2\.[0-9]*' "$tmp/bucky" | sed 's/GLIBC_//' | sort -uV | tail -1)"
  [[ "$(printf '%s\n' "$glibc" "$max_glibc" | sort -V | tail -1)" == "$max_glibc" ]] ||
    fail "$package: binary needs glibc $glibc; build it against glibc $max_glibc or older"
  local missing
  missing="$(ldd "$tmp/bucky" | grep 'not found' || true)"
  [[ -z "$missing" ]] || fail "$package: unresolved libraries: $missing"
}

rpm_listing="$(bsdtar -tf "${rpms[0]}")"
check_contents "${rpms[0]}" "$rpm_listing"
check_binary "${rpms[0]}" ./usr/bin/bucky

deb_listing="$(payload "${debs[0]}" | bsdtar -tf -)"
check_contents "${debs[0]}" "$deb_listing"
check_binary "${debs[0]}" ./usr/bin/bucky

pkg_listing="$(bsdtar -tf "${pkgs[0]}")"
check_contents "${pkgs[0]}" "$pkg_listing"
grep -qx ".PKGINFO" <<<"$pkg_listing" || fail "${pkgs[0]} has no .PKGINFO"
pkgver="$(bsdtar -xOf "${pkgs[0]}" .PKGINFO | sed -n 's/^pkgver = //p')"
[[ "$pkgver" == "${version/-/}-1" ]] || fail "${pkgs[0]} declares pkgver $pkgver, expected ${version/-/}-1"
[[ "${rpms[0]}" == "release/bucky-${version/-/\~}-1.x86_64.rpm" ]] || fail "unexpected rpm name ${rpms[0]}"
[[ "${debs[0]}" == "release/bucky_${version/-/\~}-1_amd64.deb" ]] || fail "unexpected deb name ${debs[0]}"
check_binary "${pkgs[0]}" usr/bin/bucky

if command -v desktop-file-validate >/dev/null; then
  desktop-file-validate packaging/dev.almeidx.bucky.desktop
fi

echo "verify-package: ${rpms[0]}, ${debs[0]} and ${pkgs[0]} look right (version $version)"
