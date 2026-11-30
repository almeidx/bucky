#!/usr/bin/env bash
set -euo pipefail

if [[ "${BUCKY_E2E_SKIP_BUILD:-0}" == "1" ]]; then
  test -f dist/preload/index.cjs
  test -f dist/renderer/index.html
else
  pnpm run build:main
  pnpm run build:renderer
fi

pnpm exec install-electron

# The Electron environment itself (mock bridge, X11, isolated profile) is set per launch by
# e2e/launch.ts from scripts/electron-test-launch.mjs; this script only supplies a display.
if [[ "$(uname -s)" == "Linux" && -z "${DISPLAY:-}" ]] && command -v xvfb-run >/dev/null 2>&1; then
  exec xvfb-run -a pnpm exec playwright test "$@"
fi

exec pnpm exec playwright test "$@"
