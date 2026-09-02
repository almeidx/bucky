# AGENTS.md

Instructions for coding agents working in this repository. Humans should start with
[README.md](README.md); this file is about the codebase's shape and its sharp edges.

## Build layout

Three separate compile targets, not one:

- **Main** — `tsc -p tsconfig.main.json` → `dist/main`
- **Preload** — Vite, `vite.preload.config.ts` → `dist/preload`
- **Renderer** — Vite, `vite.config.ts` → `dist/renderer`

`pnpm run build:main` runs the main `tsc` build, then the preload Vite build. The preload bundle
is built directly from `src/preload/index.ts` and does not depend on the main build's output.
`pnpm dev` runs `build:main` once — it is not watched — then starts the Vite dev server and
Electron together.

## Verification

`pnpm run check` (lint + typecheck + typecheck:e2e + unit tests) is the merge gate. Know what it
does **not** cover:

- MinIO/S3 integration tests (`src/test/integration.s3.test.ts`) skip themselves via
  `describe.skipIf(...)` whenever the `BUCKY_TEST_S3_*` env vars aren't set. A green
  `pnpm run check` does not mean the integration suite actually ran.
- Electron e2e (`pnpm run test:e2e`) and AppImage packaging verification
  (`pnpm run verify:appimage`) are separate commands, not part of `check` or `check:static`.

## The packaging-pins landmine

`package.json`'s `dependencies` includes packages that nothing in `src/`, `scripts/`, or `e2e/`
imports: `wrappy`, `util-deprecate`, `string_decoder`, `smart-buffer`, `strnum`, `socks`,
`ip-address`, `bowser`, `xml-naming`, `fast-xml-builder`, `@nodable/entities`,
`path-expression-matcher`, `@aws/lambda-invoke-store`, `@aws-sdk/token-providers`,
`@aws-sdk/xml-builder`, and `fast-glob`. These are deliberate — they pin transitive dependencies so
electron-builder packages them into the AppImage's `app.asar`. `scripts/verify-appimage.mjs`
asserts several of them are actually present in the packaged output (for example, line 19 asserts
`/node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js` exists in the asar).

**Never remove a `dependencies` entry because it looks unused without running a packaged-AppImage
verify first**: `pnpm run package:appimage` then `pnpm run verify:appimage`. `pnpm run
test:appimage` (Linux-only) is a further launch smoke test on top of that — it only starts an
already-packaged AppImage and checks it renders; it does not package or verify anything itself.
`pnpm run check` will not catch a pin removed by mistake — it only breaks release packaging, which
nothing in the fast test loop touches.

## Layering rules

- `src/renderer/` never imports from `src/main/`. The preload script (`src/preload/`) is the only
  bridge between them.
- `src/shared/` stays dependency-free: only relative imports within `src/shared/` and Node
  builtins (`node:*`). Nothing there imports from `main`, `renderer`, or `preload`.
- `src/renderer/` may import from `src/preload/` for **types only** (`import type { BuckyApi }`),
  which is how the bridge contract is declared. No value import crosses that line.
- `src/main/operations/` must not import from `src/main/ipc/`: the queue sits below the IPC
  layer. Both reach the same input validators through `src/main/normalization.ts`, which sits
  below either of them and imports nothing but `shared/types.ts`.

## Conventions

- ESM throughout, `moduleResolution: NodeNext` — import specifiers need explicit `.js` suffixes
  even when importing from `.ts` files.
- Subpath aliases `#components/*`, `#hooks/*`, `#lib/*` are defined in `package.json`'s `imports`
  field and are what the shadcn CLI (`components.json`) emits for new components. A lot of
  existing code still uses relative imports for the same modules instead — a known inconsistency,
  not a signal to "fix" wholesale as a side effect of an unrelated change.
- Modules are per-concern with colocated `*.test.ts` / `*.test.tsx`. Files named
  `*TestHarness.ts` hold shared test scaffolding, not tests themselves. A concern is not
  a function: a helper used by exactly one other module belongs _in_ that module, not in a
  file of its own. Split one out when a second consumer appears, not before.
- Re-export barrels are not the way modules are reached here: import from the module that
  declares the symbol, and do not add a module whose whole content is `export … from`.
  One aggregate survives by decision rather than accident: `test/appTestHarness.tsx`
  (test scaffolding). `shared/types.ts` is no longer one — it declares all 73 domain types
  directly, in dependency order, and imports nothing. The
  `state/*Store.ts` modules are not barrels; each one now declares its store, actions and
  selectors directly.
- Cross-cutting primitives live in one place: `shared/guards.ts` (`isRecord`),
  `main/normalization.ts` (the scalar value normalizers shared by `ipc`, `operations`, `s3`,
  `storage`, `errors`, `logging` and `security`), `main/security/redaction.ts` (`redact`, `redactText`,
  `redactOptionalText`, `redactUrl`), `main/errors/normalizedErrorRestore.ts`
  (`normalizeRestoredError`, for rebuilding a persisted `NormalizedError`),
  `main/storage/fsErrors.ts` (`isMissingFileError`, `lstatIfExists`),
  `main/ipc/ipcInputPrimitives.ts` (the IPC-only input normalizers, which bind labels onto
  `main/normalization.ts`), `main/operations/operationQueueTestUtils.ts` (operation-queue test
  scaffolding), `renderer/src/test/appTestActionMocks.ts` (`mockFn`, `mockAsyncFn`). Reach for
  those before writing a local copy — several were previously duplicated up to nine times.
  Watch the names: `configStoreNormalizationPrimitives.normalizeOptionalString` returns the
  value **untrimmed** and is deliberately not the same function as
  `normalization.normalizeOptionalTrimmedString`.
- Renderer DOM tests need the `/* @vitest-environment happy-dom */` pragma at the top of the
  file, and typically render through the `renderWithMockApi` harness in
  `src/renderer/src/test/appTestRender.tsx`. (`uploadDropDragFlow.test.tsx` stays on jsdom for
  its plain-object `dataTransfer` DragEvents.)
- The renderer test project runs with `isolate: false`: files share a worker's module registry,
  so module-level state must be reset between tests (`rendererTestSetup.ts` does this for
  stores, toasts, hotkeys, and Testing Library cleanup). Two consequences:
  - A renderer test file that calls `vi.mock()` on a first-party module MUST be listed in
    `moduleMockingRendererTests` in `vitest.config.ts` — with a shared registry, cached
    importers keep the real module and the mock silently never applies.
  - Don't rely on module re-evaluation between tests or files (no import-time side effects as
    fixtures).
- Run `pnpm run fmt` before committing — oxfmt covers Markdown/JSON/YAML too; the husky
  pre-commit hook applies the same formatting to staged files via `nano-staged`.

## Environment variables

| Variable                                                                                                                  | Consumer                                                          | Purpose                                          |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------ |
| `BUCKY_TEST_S3_ENDPOINT` / `_ACCESS_KEY` / `_SECRET_KEY` / `_BUCKET`                                                      | `src/test/integrationS3Runtime.ts`, `integrationS3TestHarness.ts` | integration-test target; all four required       |
| `BUCKY_TEST_S3_REGION` / `_CUSTOM_CA_BUNDLE` / `_MULTIPART_COPY_THRESHOLD_BYTES`                                          | `src/test/integrationS3Runtime.ts`                                | optional integration knobs                       |
| `BUCKY_MINIO_TLS`, `_PORT`, `_CONSOLE_PORT`, `_CONTAINER`, `_IMAGE`, `_MC_IMAGE`, `_CERT_DIR`, `_KEEP`, `_READY_ATTEMPTS` | `scripts/minio-podman.sh`                                         | podman MinIO harness tuning                      |
| `BUCKY_E2E_MOCK`                                                                                                          | `src/preload/index.ts` (with `NODE_ENV=test`)                     | swap preload bridge for the e2e mock             |
| `BUCKY_E2E_BACKGROUND`                                                                                                    | `src/main/index.ts` (with `NODE_ENV=test`, `BUCKY_E2E_MOCK=1`)    | keep E2E windows unfocused; hidden on macOS      |
| `BUCKY_E2E_READY_FILE`, `_QUIT_AFTER_READY`                                                                               | `src/main/app/e2eReady.ts`                                        | e2e readiness handshake                          |
| `BUCKY_E2E_LARGE_LIST`                                                                                                    | `src/preload/e2eMockObjectFixtures.ts`                            | mock fixture scaling                             |
| `BUCKY_E2E_EMPTY_SHELL`                                                                                                   | `src/preload/e2eMockStore.ts`                                     | deterministic zero-connection fixture            |
| `BUCKY_E2E_TRANSFER_STRESS`                                                                                               | `src/preload/e2eMockStore.ts:62`                                  | mock fixture scaling                             |
| `BUCKY_E2E_STARTUP_FAILURE_ONCE`                                                                                          | `src/preload/e2eMockStartup.ts`                                   | deterministic startup retry fixture              |
| `BUCKY_E2E_HOLD_BOOT`                                                                                                     | `src/preload/index.ts`                                            | deterministic boot-loading handshake             |
| `BUCKY_E2E_SKIP_BUILD`                                                                                                    | `scripts/electron-e2e.sh`                                         | reuse existing `dist/` in e2e                    |
| `BUCKY_PORTAL_RESPONSE_TIMEOUT_MS`                                                                                        | `src/main/platform/platformPortalRequest.ts:71`                   | XDG portal response timeout (runtime debug knob) |
| `BUCKY_PLATFORM_LOG`                                                                                                      | platform test harness only                                        | test-harness log path                            |
| `BUCKY_APPIMAGE_READY_TIMEOUT_MS`                                                                                         | `scripts/appimage-smoke.mjs`                                      | AppImage smoke-test timeout                      |
