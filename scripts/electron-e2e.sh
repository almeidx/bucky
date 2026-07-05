#!/usr/bin/env bash
set -euo pipefail

if [[ "${BUCKY_E2E_SKIP_BUILD:-0}" == "1" ]]; then
  test -f dist/preload/index.cjs
  test -f dist/renderer/index.html
else
  pnpm run build:main
  pnpm run build:renderer
fi

node scripts/ensure-electron-binary.mjs

export BUCKY_E2E_MOCK=1
export NODE_ENV=test

if [[ "$(uname -s)" == "Linux" && -z "${DISPLAY:-}" ]] && command -v xvfb-run >/dev/null 2>&1; then
  unset WAYLAND_DISPLAY
  export ELECTRON_OZONE_PLATFORM_HINT="${ELECTRON_OZONE_PLATFORM_HINT:-x11}"
  export GDK_BACKEND="${GDK_BACKEND:-x11}"
  exec xvfb-run -a pnpm exec playwright test "$@"
fi

exec pnpm exec playwright test "$@"
