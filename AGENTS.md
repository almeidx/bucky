# AGENTS.md

Instructions for coding agents working in this repository.

- [README.md](README.md): product overview and getting started.
- [Development](docs/development.md): build, test, and debugging commands.
- [Local data and credentials](docs/local-data.md): storage behavior and file locations.
- [Troubleshooting](docs/troubleshooting.md): common user problems.

## Product documentation

Describe Bucky as a **browser for S3-compatible object storage**. Lead with what users can
do: browse, preview, transfer, organize, inspect, and share objects. Keep alpha status and
current Linux support brief. Put Electron, build, packaging, and platform internals in
technical documentation when relevant. Keep the README concise and link to detailed guides.
Verify feature claims against the implementation; provider templates do not guarantee every
provider supports every operation.

## Build layout

Three separate compile targets:

- **Main** — `tsc -p tsconfig.main.json` → `dist/main`
- **Preload** — Vite, `vite.preload.config.ts` → `dist/preload`
- **Renderer** — Vite, `vite.config.ts` → `dist/renderer`

`pnpm run build:main` runs the main `tsc` build, then the preload Vite build. The preload bundle
is built directly from `src/preload/index.ts` and does not depend on the main build's output.
`pnpm dev` runs `build:main` once, then starts the renderer dev server, main TypeScript watch,
preload Vite watch, and Electron together. Nodemon restarts Electron when the compiled main
or preload output changes.

## Verification

`pnpm run check` (lint + typecheck + typecheck:e2e + unit tests) is the merge gate. Know what it
does **not** cover:

- `vitest.config.ts` excludes `src/test/**`. Run `pnpm run test:integration` separately
  with all four required `BUCKY_TEST_S3_*` variables, or use `pnpm run test:silo` /
  `pnpm run test:silo:tls`. The integration suite skips when its required variables are
  missing; a green unit-test run does not validate S3 integration.
- Electron e2e (`pnpm run test:e2e`) and Linux package verification
  (`pnpm run verify:package`) are separate commands, not part of `check` or `check:static`.

## Packaging dependencies

`package.json`'s `dependencies` includes packages that nothing in `src/`, `scripts/`, or `e2e/`
imports: `wrappy`, `util-deprecate`, `string_decoder`, `smart-buffer`, `strnum`, `socks`,
`ip-address`, `bowser`, `xml-naming`, `fast-xml-builder`, `@nodable/entities`,
`path-expression-matcher`, `@aws/lambda-invoke-store`, `@aws-sdk/token-providers`,
`@aws-sdk/xml-builder`, and `fast-glob`. These are deliberate — they pin transitive dependencies so
electron-builder packages them into the packaged `app.asar`. `scripts/verify-package.mjs`
checks packaged files and dependencies; its `requiredAsarEntries` list includes
`/node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js`.

**Never remove a `dependencies` entry because it looks unused without running a package verify
first**: `pnpm run package:linux` then `pnpm run verify:package`. `pnpm run test:package`
(Linux-only) is a further launch smoke test on top of that — it only starts the already-packaged
app in `release/linux-unpacked` and checks it renders; it does not package or verify anything itself.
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
- `src/shared/ipc.ts` is the IPC contract: every invoke channel (arguments, result, whether
  errors travel as `NormalizedIpcResult`) and push channel is declared there once. Preload
  builds `window.bucky` from it and `src/main/ipc/ipc.ts` must register a handler for every
  channel. Adding a method means a table entry, a handler, and the e2e mock
  (`src/preload/e2eMock.ts`).
- `src/shared/commands.ts` is the command catalogue (label, key, availability rules). The
  native menu, command palette, window shortcuts, toolbar and context menus project from it;
  `src/renderer/src/features/commands/commands.ts` maps each command to what it runs. Adding
  a command means a catalogue entry, a runner line, and listing it on the surfaces that show it.

## Renderer layout

- `src/renderer/src/features/<feature>/` holds a feature's actions, components, dialogs and
  tests together. Features depend on `app/` (app-wide infrastructure: `buckyApi()`, request
  guards, focus targets, bucket list, view state, clipboard, command context), `state/`
  (stores), `components/ui/` (vendored shadcn) and on other features in one direction only;
  `app/` and `state/` never import a feature.
- Actions are exported module functions that import the stores, `buckyApi()` and other
  actions they use; components import the actions they invoke. Do not pass stores, the api or
  actions through option objects or props.
- Dialogs are declared in `DIALOGS` (`features/workspace/DialogRenderer.tsx`): a new dialog
  kind is its state type in `state/dialogState.ts`, its component, and one table entry.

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
  `src/renderer/src/test/appTestHarness.tsx` is an intentional aggregate for test scaffolding.
  `src/shared/types.ts` declares domain types directly and imports nothing.
  Renderer `state/*Store.ts` modules declare their stores, actions, and selectors directly.
- Cross-cutting primitives live in one place: `shared/guards.ts` (`isRecord`,
  `isTerminalOperationStatus`), `main/normalization.ts` (the scalar value normalizers and the
  connection id / bucket / object key normalizers shared by `ipc`, `operations`, `s3`, `config`,
  `storage`, `errors`, `logging` and `security`), `main/security/redaction.ts` (`redact`,
  `redactText`, `redactOptionalText`, `redactUrl`), `main/errors/normalizedErrorRestore.ts`
  (`normalizeRestoredError`, for rebuilding a persisted `NormalizedError`),
  `main/storage/fsErrors.ts` (`isMissingFileError`, `lstatIfExists`),
  `main/storage/privateFile.ts` (atomic 0600 writes, save serialization, schema-version check),
  `main/ipc/ipcInputPrimitives.ts` (the IPC-only input normalizers),
  `main/operations/operationQueueTestUtils.ts` (operation-queue test scaffolding, including the
  queue factory), `main/storage/tempAppPathsTestHarness.ts` (temp `AppPaths`). Reach for those
  before writing a local copy.
  Each store's restore normalizers are private to it and differ on purpose (config trims,
  state keeps values verbatim); `normalization.normalizeOptionalTrimmedString` is not a
  substitute for the config store's untrimmed variant.
- Renderer DOM tests need the `/* @vitest-environment happy-dom */` pragma at the top of the
  file. Full-app tests render through `renderWithMockApi`; tests of action functions call them
  against the real stores after `installMockApi` (both in
  `src/renderer/src/test/appTestRender.tsx`). (`uploadDropDragFlow.test.tsx` stays on jsdom for
  its plain-object `dataTransfer` DragEvents.)
- The renderer test project runs with `isolate: false`: files share a worker's module registry,
  so module-level state must be reset between tests. Stores are created with `sessionStore` and
  any other module-level state registers with `onAppSessionReset` (`state/appSession.ts`);
  `rendererTestSetup.ts` resets the session, toasts, hotkeys, and Testing Library after each
  test. Two consequences:
  - A renderer test file that calls `vi.mock()` on a first-party module MUST be listed in
    `moduleMockingRendererTests` in `vitest.config.ts` — with a shared registry, cached
    importers keep the real module and the mock silently never applies.
  - Don't rely on module re-evaluation between tests or files (no import-time side effects as
    fixtures).
- Run `pnpm run fmt` before committing — oxfmt covers Markdown/JSON/YAML too; the husky
  pre-commit hook applies the same formatting to staged files via `nano-staged`.

## Environment variables

Common variables are listed below. The Electron test-launch environment (`BUCKY_E2E_MOCK`,
`NODE_ENV=test`, X11 and XDG variables) is declared once in `scripts/electron-test-launch.mjs`
and used by both `e2e/launch.ts` and the packaged-app smoke test.

| Variable                                                                                                                 | Consumer                                                         | Purpose                                          |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------ |
| `BUCKY_TEST_S3_ENDPOINT` / `_ACCESS_KEY` / `_SECRET_KEY` / `_BUCKET`                                                     | `src/test/integration.s3.test.ts`, `integrationS3TestHarness.ts` | integration-test target; all four required       |
| `BUCKY_TEST_S3_REGION` / `_CUSTOM_CA_BUNDLE` / `_MULTIPART_COPY_THRESHOLD_BYTES`                                         | `src/test/integration.s3.test.ts`                                | optional integration knobs                       |
| `BUCKY_SILO_TLS`, `_PORT`, `_CONSOLE_PORT`, `_CONTAINER`, `_IMAGE`, `_MC_IMAGE`, `_CERT_DIR`, `_KEEP`, `_READY_ATTEMPTS` | `scripts/silo-podman.sh`                                         | podman Silo harness tuning                       |
| `BUCKY_E2E_MOCK`                                                                                                         | `src/preload/index.ts` (with `NODE_ENV=test`)                    | swap preload bridge for the e2e mock             |
| `BUCKY_E2E_BACKGROUND`                                                                                                   | `src/main/index.ts` (with `NODE_ENV=test`, `BUCKY_E2E_MOCK=1`)   | keep E2E windows unfocused; hidden on macOS      |
| `BUCKY_E2E_READY_FILE`, `_QUIT_AFTER_READY`                                                                              | `src/main/app/e2eReady.ts`                                       | e2e readiness handshake                          |
| `BUCKY_E2E_*` fixture knobs (`_LARGE_LIST`, `_EMPTY_SHELL`, `_TRANSFER_STRESS`, `_STARTUP_FAILURE_ONCE`, delays, …)      | `E2eMockEnv` in `src/preload/e2eMockFixtures.ts`                 | every mock knob is declared and documented there |
| `BUCKY_E2E_HOLD_BOOT`                                                                                                    | `src/preload/index.ts`                                           | deterministic boot-loading handshake             |
| `BUCKY_E2E_SKIP_BUILD`                                                                                                   | `scripts/electron-e2e.sh`                                        | reuse existing `dist/` in e2e                    |
| `BUCKY_PORTAL_RESPONSE_TIMEOUT_MS`                                                                                       | `src/main/platform/platformPortal.ts`                            | XDG portal response timeout (runtime debug knob) |
| `BUCKY_PLATFORM_LOG`                                                                                                     | platform test harness only                                       | test-harness log path                            |
| `BUCKY_PACKAGE_READY_TIMEOUT_MS`                                                                                         | `scripts/package-smoke.mjs`                                      | packaged-app smoke-test timeout                  |
