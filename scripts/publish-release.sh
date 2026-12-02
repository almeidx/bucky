#!/usr/bin/env bash
# Tag the release commit and publish the GitHub release with the signed packages
# in release/. Safe to re-run: a draft left by a failed run is resumed, and an
# already published release is left alone.
#
# Environment: TAG (vX.Y.Z), RELEASE_COMMIT (full SHA), PRERELEASE (true|false),
# and GH_TOKEN / GH_REPO for gh.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() {
  echo "publish-release: $*" >&2
  exit 1
}

version="$(scripts/release-version.sh check "${TAG:?TAG is required}")"
[[ "$TAG" == "v$version" ]] || fail "TAG must be v$version"
expected_prerelease=false
[[ "$version" == *-* ]] && expected_prerelease=true
[[ "${PRERELEASE:-}" == "$expected_prerelease" ]] || fail "PRERELEASE must be $expected_prerelease for $version"
[[ "${RELEASE_COMMIT:-}" =~ ^[0-9a-f]{40}$ ]] || fail "RELEASE_COMMIT must be a full commit SHA"
[[ "$(git rev-parse --verify 'HEAD^{commit}')" == "$RELEASE_COMMIT" ]] || fail "checkout does not match $RELEASE_COMMIT"

tag_ref="refs/tags/$TAG"
local_tag="$(git tag --list "$TAG")"
if [[ -n "$local_tag" && "$(git rev-parse --verify "$tag_ref^{commit}")" != "$RELEASE_COMMIT" ]]; then
  fail "local tag $TAG does not match $RELEASE_COMMIT"
fi

# The commit the remote tag points at, or nothing. Never trust a local ref for this.
remote_commit() {
  local refs peeled plain commit
  refs="$(git ls-remote --tags origin "$tag_ref" "$tag_ref^{}")"
  peeled="$(awk -v ref="$tag_ref^{}" '$2 == ref { print $1 }' <<<"$refs")"
  plain="$(awk -v ref="$tag_ref" '$2 == ref { print $1 }' <<<"$refs")"
  commit="${peeled:-$plain}"
  if [[ -n "$commit" && "$commit" != "$RELEASE_COMMIT" ]]; then
    fail "remote tag $TAG does not match $RELEASE_COMMIT"
  fi
  echo "$commit"
}
remote="$(remote_commit)"

# Lookups by tag do not find drafts, so list every release.
releases="$(gh api --paginate --slurp 'repos/{owner}/{repo}/releases?per_page=100')"
matches="$(jq --arg tag "$TAG" '[.[][] | select(.tag_name == $tag)]' <<<"$releases")"
[[ "$(jq length <<<"$matches")" -le 1 ]] || fail "multiple releases match $TAG; refusing to pick one"
draft="$(jq -r 'if length == 0 then "none" else (.[0].draft | tostring) end' <<<"$matches")"
if [[ "$draft" == false ]]; then
  [[ -n "$remote" ]] || fail "published release $TAG has no remote tag; refusing to recreate it"
  echo "Release $TAG is already published at $RELEASE_COMMIT; nothing to do."
  exit 0
fi

shopt -s nullglob
assets=(release/*.rpm release/*.pkg.tar.zst release/*.pkg.tar.zst.sig release/SHA256SUMS)
[[ ${#assets[@]} -eq 4 ]] || fail "expected an rpm, an Arch package, its signature and SHA256SUMS in release/"
for file in "${assets[@]}" release_notes.txt; do
  [[ -f "$file" && -s "$file" ]] || fail "$file is missing or empty"
done

if [[ -z "$remote" ]]; then
  [[ -n "$local_tag" ]] || git tag -a "$TAG" "$RELEASE_COMMIT" -m "Release $TAG"
  # A fully qualified push refuses to replace a tag created concurrently.
  git push origin "$tag_ref:$tag_ref"
fi
[[ "$(remote_commit)" == "$RELEASE_COMMIT" ]] || fail "remote tag $TAG disappeared"

metadata=(--title "Bucky $TAG" --notes-file release_notes.txt "--prerelease=$PRERELEASE")
if [[ "$draft" == true ]]; then
  echo "Resuming draft release $TAG."
  gh release edit "$TAG" "${metadata[@]}"
else
  gh release create "$TAG" --draft --verify-tag "${metadata[@]}"
fi
# Replacing assets is safe while the release is a draft.
gh release upload "$TAG" --clobber "${assets[@]}"
[[ "$(remote_commit)" == "$RELEASE_COMMIT" ]] || fail "remote tag $TAG disappeared before publication"
gh release edit "$TAG" --tag "$TAG" --draft=false --verify-tag
echo "Published release $TAG at $RELEASE_COMMIT."
