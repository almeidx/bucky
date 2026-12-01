#!/usr/bin/env bash
# The release version is the workspace version in Cargo.toml.
#
#   release-version.sh print              print the current version
#   release-version.sh check [VERSION]    fail unless it is valid (and equals VERSION)
#   release-version.sh next KIND [PREID]  print the version after a patch, minor,
#                                         major or prerelease bump (npm semantics)
#   release-version.sh prepare VERSION    write VERSION to Cargo.toml and Cargo.lock
set -euo pipefail
cd "$(dirname "$0")/.."

semver='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-([0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*))?$'

current() {
  sed -n '/^\[workspace\.package\]/,/^\[/{s/^version = "\(.*\)"$/\1/p;}' Cargo.toml
}

normalize() {
  local version="${1#v}"
  if [[ ! "$version" =~ $semver ]]; then
    echo "Release version must use SemVer like 1.2.3 or 1.2.3-beta.1, got '$1'." >&2
    exit 1
  fi
  echo "$version"
}

next() {
  local kind="$1" preid="${2:-alpha}" version
  version="$(normalize "$(current)")"
  [[ "$version" =~ $semver ]]
  local major="${BASH_REMATCH[1]}" minor="${BASH_REMATCH[2]}" patch="${BASH_REMATCH[3]}" pre="${BASH_REMATCH[5]}"
  case "$kind" in
    major)
      if [[ -n "$pre" && "$minor" == 0 && "$patch" == 0 ]]; then echo "$major.0.0"; else echo "$((major + 1)).0.0"; fi
      ;;
    minor)
      if [[ -n "$pre" && "$patch" == 0 ]]; then echo "$major.$minor.0"; else echo "$major.$((minor + 1)).0"; fi
      ;;
    patch)
      if [[ -n "$pre" ]]; then echo "$major.$minor.$patch"; else echo "$major.$minor.$((patch + 1))"; fi
      ;;
    prerelease)
      if [[ "$pre" =~ ^${preid}\.([0-9]+)$ ]]; then
        echo "$major.$minor.$patch-$preid.$((BASH_REMATCH[1] + 1))"
      elif [[ -n "$pre" ]]; then
        echo "$major.$minor.$patch-$preid.0"
      else
        echo "$major.$minor.$((patch + 1))-$preid.0"
      fi
      ;;
    *)
      echo "Bump must be major, minor, patch or prerelease." >&2
      exit 1
      ;;
  esac
}

case "${1:-}" in
  print)
    normalize "$(current)"
    ;;
  check)
    version="$(normalize "$(current)")"
    if [[ -n "${2:-}" && "$version" != "$(normalize "$2")" ]]; then
      echo "Expected release version $(normalize "$2"), found $version." >&2
      exit 1
    fi
    echo "$version"
    ;;
  next)
    next "${2:?usage: release-version.sh next KIND [PREID]}" "${3:-alpha}"
    ;;
  prepare)
    version="$(normalize "${2:?usage: release-version.sh prepare VERSION}")"
    if [[ "$version" == "$(current)" ]]; then
      echo "Release version is already $version." >&2
      exit 1
    fi
    sed -i "/^\[workspace\.package\]/,/^\[/s/^version = \".*\"$/version = \"$version\"/" Cargo.toml
    cargo update --workspace --quiet
    echo "$version"
    ;;
  *)
    echo "Usage: release-version.sh print | check [VERSION] | next KIND [PREID] | prepare VERSION" >&2
    exit 2
    ;;
esac
