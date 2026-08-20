# Cleanup pass

A hygiene pass over the Electron app: delete what nothing reaches, collapse the module
sprawl, unify code that was copied rather than shared, and close the security gaps that
were actually reachable. Behaviour is unchanged throughout — the test suite is the proof,
and it stayed green at every commit.

Baseline is `3b85525` ("test: consolidate the test suite"), landing as PR #129. 16 commits,
one concern each.

## Metrics

### Files

| Area            | Before | After | Δ        |
| --------------- | -----: | ----: | -------- |
| `src/main`      |    361 |   310 | −51      |
| `src/renderer`  |   1440 |  1127 | −313     |
| `src/shared`    |     35 |    34 | −1       |
| `src/preload`   |     21 |    20 | −1       |
| `src/test`      |     14 |    13 | −1       |
| **`src` total** |   1871 |  1504 | **−367** |

Non-test source files 1412 → 1045 (−367). Test files: 418, unchanged. Source files under
25 lines: 316 → 145. **Pure re-export barrel modules: 108 → 2.**

Diff across the whole pass: 914 files changed, 10,338 insertions, 12,175 deletions.

### Lines

| Area           |  Before |   After | Δ      |
| -------------- | ------: | ------: | ------ |
| `src/main`     |  41,847 |  41,598 | −249   |
| `src/renderer` | 114,742 | 113,126 | −1,616 |
| `src/shared`   |   2,669 |   2,668 | −1     |
| `src/preload`  |   2,630 |   2,632 | +2     |

LOC falls much less than file count, which is the point: almost everything removed was
import blocks, export lines and file headers rather than logic.

The merge tooling initially rewrote all-type import statements from
`import type { X } from "m"` into `import { type X } from "m"`. Those are **not**
equivalent: under `verbatimModuleSyntax` the first is erased entirely while the second
degrades to `import {} from "m"` — a side-effect import that evaluates the module.
Demonstrated with `tsc`:

```
verbatimModuleSyntax: false        verbatimModuleSyntax: true
import type { X }  → (erased)      import type { X }  → (erased)
import { type X }  → (erased)      import { type X }  → import {} from "./m.js"
```

The flag is off today, so nothing shipped wrong, but leaving 409 statements in a form
whose meaning depends on a compiler flag is exactly the latent hazard this pass exists to
remove. All 409 are back to `import type { … }`, and no surviving file now differs from
`main` only in import formatting (it was 96 before the fix). The 413 genuinely mixed
`import { …, type X }` statements are untouched and semantically identical under every
flag setting, since the value binding imports the module anyway — the baseline had 434 of
those, so that form is the codebase's own convention, not something introduced here.

### Dependencies

|                        |     Before | After |
| ---------------------- | ---------: | ----: |
| `dependencies`         |         32 |    32 |
| `devDependencies`      |         45 |    44 |
| `optionalDependencies` |          1 |     1 |
| installed transitive   |        958 |   949 |
| `pnpm audit`           | 1 moderate | **0** |

### Build and gate

|                           |                    Before |                         After |
| ------------------------- | ------------------------: | ----------------------------: |
| renderer JS bundle        | 1,243.71 kB (gzip 357.24) | **1,169.12 kB (gzip 332.96)** |
| renderer CSS              |    120.43 kB (gzip 20.05) |        120.40 kB (gzip 20.04) |
| `dist/main`               |               1,064,936 B |                   1,029,323 B |
| `dist/renderer`           |               1,441,315 B |                   1,366,693 B |
| `dist/preload`            |                 266,577 B |                     266,831 B |
| `build:main`              |                       3 s |                           4 s |
| `build:renderer`          |                       4 s |                           2 s |
| `lint`                    |                       2 s |                           2 s |
| `typecheck`               |                       5 s |                           5 s |
| unit tests                |              294 s (3211) |              **194 s (3211)** |
| e2e                       |                104 s (29) |                    104 s (29) |
| AppImage package + verify |                      pass |                          pass |

The unit suite is ~34% faster purely from having a third fewer modules to transform and
link; no test was removed or weakened.

### One baseline correction

`pnpm test` was **red at baseline in this container**, not green:
`configStore.test.ts > "retries a deferred corrupt-config backup before the next overwrite"`
denies writes with `chmod 0o500` to force an `EACCES`. Root ignores directory permission
bits, so the rename succeeds and the assertion fails for any uid-0 environment. The first
commit skips that one case under `process.getuid?.() === 0`; it still runs normally as a
non-root user. Everything after that is measured against a genuinely green gate.

## What was deleted, and why

### Dependency

- **`@tanstack/react-router`.** `router.tsx` built a hash-history router whose entire route
  tree was one index route rendering `<App />`. Nothing navigated, nothing read route
  params, no test or e2e spec touched the URL. Folded `HotkeysProvider` + `<App />` straight
  into `main.tsx`. Worth 74.6 kB raw / 24.3 kB gzipped of the renderer bundle — the whole
  bundle reduction in this pass.

The 16 packages in `dependencies` that nothing imports (`wrappy`, `util-deprecate`,
`string_decoder`, `smart-buffer`, `strnum`, `socks`, `ip-address`, `bowser`, `xml-naming`,
`fast-xml-builder`, `@nodable/entities`, `path-expression-matcher`, `@aws/lambda-invoke-store`,
`@aws-sdk/token-providers`, `@aws-sdk/xml-builder`, `fast-glob`) are **deliberate packaging
pins** per AGENTS.md and were left alone. `knip` flags every one of them; that report is a
false positive, confirmed by running `package:appimage:prepared` + `verify:appimage`, which
still pass.

### Dead code

- **9 orphaned barrel modules** with zero importers anywhere in `src/`, `e2e/` or the build
  configs — `errorNormalizationHelpers.ts`, `loadAllState.ts`, `browserNavigationTargets.ts`,
  `optimisticRenameState.ts`, `sidebarBucketOpenState.ts`, `metadataRewriteDialogState.ts`,
  `renameDialogHelpers.ts`, `components/dialogs/useRegionAdoptionActions.ts` (an orphaned
  duplicate of the `app/region-adoption/` module of the same name), `transferPathHelpers.ts`.
- **A no-op IIFE** closing `main/index.ts`:
  `void (async (_snapshot?: RendererSnapshot) => undefined)();` — its only effect was keeping
  an otherwise-unused import alive.
- **102 re-exported names** across 34 modules that nothing consumed _through_ the module
  exposing them, and the **102 functions and constants** that turned out to be module-private
  once those forwards were gone (now un-exported rather than deleted, since they are used
  in-file). Largest: `utils/appHelpers.ts` (16 forwards), `dialogs/dialogHelpers.ts` (10),
  `state/dialogState.ts` (7).
- **`appControllerStateModelStoreTestFixtures.ts`** entirely — four fixture builders, no importer.
- **`buckyApi.ts`'s `setBuckyApiForTests`** and the `testApi` slot it wrote to. Nothing ever
  called it, so `getBuckyApi()` always read `window.bucky`; the renderer harness installs
  `window.bucky` directly.
- **`paths.ts` `pathExists()` and `appUserAgent()`**, **`importers.ts` `sourceFileLabel()`**:
  no caller anywhere, exercised only by assertions on their own return values. The assertions
  went with them.
- **`shared/typesCore.ts` `BucketName`** — a branded type nothing ever names. (`Brand` itself
  stays; the other branded ids are built from it.)
- **`.boot-panel`** in `app-shell.css` — no element carries that class.
- **`BUCKY_TEST_S3_SKIP_TLS`** in `scripts/minio-podman.sh`. The harness exported it both when
  printing the env and when invoking the integration run; nothing has ever read it. The TLS
  integration path runs off `BUCKY_TEST_S3_CUSTOM_CA_BUNDLE`, untouched.

There was **no commented-out code, no TODO/FIXME markers and no unused feature flags** to
find — the repo was already clean on that axis. Every `oxlint-disable` carries a reason.
Every `components/ui/*` primitive has at least one production importer.

## Structure

### Renderer state: 80 files → 40

Each TanStack store was spread over four files that only separated declaration from
delegation:

```
xStoreCore.ts     the store
xStoreActions.ts  free functions forwarding 1:1 to store.actions.*
xSelectors.ts     one-line useSelector hooks
xStore.ts         a barrel re-exporting all three
```

The barrel is what every call site already imports (`dialogStore` has 209 importers,
`objectPageStore` 232) and the three implementation files had almost no importers outside
their own family. Merging them into the barrel keeps every public name and import path
identical. `rendererSnapshot` was the same shape one level deeper — its selector file was
itself a barrel over five more selector files that imported the core back; those are now one
179-line module, which also removes the import cycle a naive merge would have created.

The merge surfaced one real bug-in-waiting: `THEME_MODE_STORAGE_KEY` was declared
identically in two files of the theme family. Now one declaration, same `"bucky.themeMode"`
value.

### Barrels: 108 → 2

106 modules containing nothing but `export … from` lines stood between call sites and the
modules that actually define the symbols. Each call site now imports from the defining
module; barrel-of-barrel chains were collapsed in dependency order so no intermediate hop
survives.

The cost of removing even the wide ones was far lower than the importer counts suggest,
because most importers were already pulling names that all came from a single module behind
the barrel. `shared/model.ts` had 110 importers and needed 20 extra import statements;
`s3Adapter.ts` (43 importers), `state/dialogSourceHelpers.ts` and
`dialogs/objectDetailSubmitActionRunner.ts` needed none at all. Across the last 17, 74 extra
import statements against 18 deleted files — **net 278 fewer lines**.

`s3Adapter.ts` was handled differently: it existed only to give `s3AdapterFacade.ts` a nicer
name, so the facade now carries that name directly and the hop disappears without renaming
anything at a call site.

Two remain, both deliberate:

| Barrel                    | Importers | Cost to inline         | Why it stays                                                                                                                                                                                                  |
| ------------------------- | --------: | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/types.ts`         |       839 | +578 import statements | `export type *` over six type modules. Type-only, so it compiles to nothing — no runtime indirection at all. Inlining touches more files than the rest of this branch combined and belongs in its own change. |
| `test/appTestHarness.tsx` |       138 | +193 import statements | Test scaffolding only. Every importer is a test file; splitting it makes each one name up to four harness modules.                                                                                            |

Neither is load-bearing — both are one mechanical pass away from gone if that trade looks
different to you.

### Single-consumer micro-modules: 249 folded in

The dominant shape of the sprawl: 291 modules (median ~25 LOC) each holding one helper that
**exactly one** non-test module imported. Splitting them bought no reuse and no independent
testability — every one was reached through its single consumer — while costing a file, an
import block and an export surface.

41 in `src/main` and 208 in `src/renderer` are now folded into their consumer, deepest-first
so chains collapse in one pass, capped so no merged file exceeds ~350–400 lines. The
renderer pass typechecked **every merge individually** and rolled back any that regressed;
36 candidates that looked mergeable are deliberately still separate as a result.

The clearest single win is `src/main/errors`: 14 source files → 2. `errors.ts` now holds
`normalizeError` together with the transport and provider classification it dispatches to,
which is the order you read them in anyway.

Three kinds of module were excluded on purpose:

- `components/ui/*` — the shadcn registry surface. `components.json` points the CLI at that
  directory and re-adding a component rewrites the file there.
- Anything a test replaces with `vi.mock()`. Folding away a mocked module leaves the mock
  silently pointing at nothing — exactly the trap `vitest.config.ts`'s
  `moduleMockingRendererTests` note warns about. (An earlier run without this exclusion
  dissolved two seams and broke `useDownloadActions.test.tsx`; the run was discarded.)
- `.tsx` components with a colocated test, so no test is left named after a component that
  no longer lives in a file of that name.

### Process boundaries

Verified clean, no violations to fix:

- `src/renderer` → `src/main`: none.
- `src/main` / `src/preload` → `src/renderer`: none.
- `src/shared`: imports only relative paths and `node:*` (plus `vitest` in its own tests).
- `src/renderer` → `src/preload`: 166 imports, **all type-only** (`import type { BuckyApi }`),
  which is how the bridge contract is declared rather than a violation.

Two rules that were true but undocumented are now written down in AGENTS.md, along with a
third the dedup work established (`main/operations` must not import `main/ipc`).

## Duplication

Every item below was confirmed by hashing function bodies, not by eye.

| Helper                                                       |                     Copies | Now lives in                     |
| ------------------------------------------------------------ | -------------------------: | -------------------------------- |
| `isRecord`                                                   | 9 identical + 1 equivalent | `shared/guards.ts`               |
| `normalizeRequiredString` (in `src/main/ipc`)                |                          4 | `ipc/ipcInputPrimitives.ts`      |
| `isMissingFileError`                                         |                          4 | `main/storage/fsErrors.ts`       |
| `normalizeRequiredId`, `normalizeConnectionId` (ipc)         |                     3 each | `ipc/ipcInputPrimitives.ts`      |
| `throwIfAborted`                                             |                          3 | `operationQueueTransferState.ts` |
| `interface ByteProgress`                                     |                          3 | `operationQueueTransferState.ts` |
| `lstatIfExists`                                              |                          2 | `main/storage/fsErrors.ts`       |
| `formatByteProgress`                                         |                          2 | `operationQueueTransferState.ts` |
| `normalizeRemoteConflictPolicy`                              |                          2 | `operationQueueScalarInputs.ts`  |
| `redactText`                                                 |                          2 | `main/security/redaction.ts`     |
| `deferred` / `makeLogger` / `connectionId` / `drainReadable` |              5 / 4 / 4 / 2 | `operationQueueTestUtils.ts`     |

`ipcBrowserInputPrimitives.ts` was renamed `ipcInputPrimitives.ts`, since after consolidation
it serves every IPC handler rather than just the browser ones.

### Deliberately left separate

Things that look like duplicates and are not:

- **`preload/droppedFileSystemEntries.ts`'s `isRecord`** accepted arrays, which the
  `DataTransfer` parsing relies on. Renamed `isObjectLike` with a comment, so the difference
  is visible rather than inviting a future "cleanup" that changes behaviour.
- **`normalizeConnectionId` in `config/` and `storage/`** mint a UUID and return `undefined`
  respectively — both are restore paths that must not throw. `operationQueueStarters`' copy
  _did_ match the IPC one, but sharing it would make the operation queue depend on the IPC
  layer, so it now routes through its own layer's `normalizeRequiredString`.
- **`loggerDiagnostics.ts`'s `redactString`** looks like the report one but does not `.trim()`.
  Folding it in would change what the diagnostics log records.
- **`makeLogger`** in the upload and runtime harnesses genuinely differ from the other four.

## React

The renderer was already disciplined here, and the honest finding is that there was little
to do. Across ~1,100 files: 69 `useState`, 69 `useEffect`, **10 `useMemo`, 17 `useCallback`,
zero `React.memo`, zero `useReducer`**. Shared state lives in TanStack stores rather than
lifted React state, which is why the counts are so low.

Every surviving `useCallback` is load-bearing — callback refs (`surfaceRef`, `containerRef`,
`toolbarRef`, where an unstable identity re-fires the ref), and `getItemKey` for TanStack
Virtual. The `useMemo`s are selector-result identity stabilisation and an
`activeRowIndex` search over the row list. **Nothing was removed as noise, because there was
no noise to remove.**

Two real fixes:

- **`AppShell` subscribed to `useDraggingUpload()` only to pass it to
  `<UploadDropHint visible={…} />`.** Dragging a file over the window toggles that flag on
  every `dragenter`/`dragleave`, so each toggle re-rendered the whole shell — `Sidebar`,
  `AppWorkspace`, `AppOverlayLayer` — to show or hide one hint. `UploadDropHint` now reads the
  store itself and takes no props, so a drag re-renders only the hint. Its test drives the
  store instead of a prop and additionally covers the hide transition.
- **`PathBar` mirrored its `value` prop into `draft` state via
  `useEffect(() => setDraft(value), [value])`** — the textbook version of an effect that only
  copies one value into another. It renders the stale draft once before correcting it, so the
  previous prefix briefly reappears after a navigation. Replaced with the render-phase
  adjustment React recommends for this case, which corrects before anything is committed. A
  `key`-based reset was not an option: `PathBar`'s input is a focus target after startup
  recovery and remounting would drop focus.

Effects that survive review and were left alone: the `useLayoutEffect` + ref pairs in
`useResponsiveAppSidebar` and `useObjectTableSortLayout` (refs used to detect transitions
inside media-query listeners, not state mirrors), and the dialog-form effects that push
dialog state into TanStack Form fields (a bridge between two state systems, not a mirror).

## Step 4 — state library: not worth it, already answered

**Decision: change nothing. Do not add Jotai; do not migrate.**

The evaluation asks Jotai vs TanStack Store. The repo already runs **TanStack Store**, and
it is the right fit for the state that is actually there:

- Shared client state is **13 coarse stores** — `appUi`, `bucketList`, `commandPalette`,
  `contextMenu`, `dialog`, `filterDraft`, `objectDetails`, `objectListFocus`, `objectPage`,
  `rendererSnapshot`, `requestLifecycle`, `themeMode`, `transferActivity` — each a single
  state object with a handful of fields, read through named selector hooks.
- That is exactly TanStack Store's stated sweet spot: a small number of coarse, derived-heavy
  shared stores. Jotai's advantage is fine-grained bottom-up atoms with many independent
  subscribers, which is not the shape here — there is no atom-per-row, atom-per-field graph
  to model.
- Swapping libraries would touch every one of the 13 stores and their ~250 consuming call
  sites to arrive at the same behaviour. That is a migration with no user-visible payoff.
- Server/async state is not in the store layer at all: S3 listings, transfers and reports are
  owned by the main process and pushed to the renderer through the preload snapshot bridge.
  It stays there, per the brief.

React Context is used in exactly one app-level place (`AppContextMenuLayer`, passing menu
bindings down) plus two shadcn primitives, so there is no wide-context re-render problem for
a state library to solve either.

Step 3 did lower the one subscription that was genuinely too high (`useDraggingUpload`). The
rest of the store reads are already at the component that uses them.

## Security

| #   | Finding                                                                                    | Severity      | Status                |
| --- | ------------------------------------------------------------------------------------------ | ------------- | --------------------- |
| 1   | `commandExists()` interpolated its argument into `sh -c "command -v ${command}"`           | Low (latent)  | **Fixed**             |
| 2   | `dbus-next` pins `xml2js` `^0.4.17`; `<0.5.0` is prototype-polluting (GHSA-776f-qx25-q3cc) | Moderate      | **Fixed**             |
| 3   | No sender validation on `platform:open` / `platform:reveal` / the file-dialog channels     | Low           | **Fixed**             |
| 4   | No sender validation on the other 40 IPC handlers                                          | Informational | Not fixed — see below |
| 5   | `object:presign` handler takes an implicitly-typed `request`                               | Informational | Not fixed — see below |
| 6   | `commandExists` `sh -c` fallback is unreachable in practice                                | Informational | Left in place         |

**1 — shell injection (fixed).** `commandExists()` built its shell script by interpolation.
Every current caller passes a literal (`"xdg-open"`, `"gdbus"`), so nothing is exploitable
today, but the shape hands shell injection to any future caller with a dynamic name. The
name now goes in as a positional argument — `sh -c 'command -v "$1"' sh <command>` — which is
injection-proof and behaves identically for real command names (verified: `sh` → true,
unknown → false, `x; echo pwned` → false).

**2 — xml2js (fixed).** Reachable from D-Bus introspection XML returned by the desktop
portal, i.e. from anything on the user's session bus. Overridden to `^0.6.2` in
`pnpm-workspace.yaml`; 0.6.x keeps the exact API `dbus-next` uses (`new Parser().parseString`,
`new Builder({headless}).buildObject`). `pnpm audit` now reports no known vulnerabilities.
Verified this does not disturb release packaging: `package:appimage:prepared` +
`verify:appimage` both pass. Also checked the rest of that subtree — `dbus-next` pulls
`event-stream@3.3.4`, which is the _safe_ pin, not the compromised `3.3.6`; no
`flatmap-stream` anywhere.

**3 — sender validation (fixed).** `platform:open`, `platform:reveal` and the three native
file-dialog channels hand a renderer-supplied path to the desktop portal, `xdg-open` or a
native dialog. They now answer only the window this app creates — the same check `menu.ts`
already applied to `menu:state` — with a test that each of the six channels rejects a foreign
sender and that no dialog or shell call escapes.

**4 — the other handlers (reported, not fixed).** The remaining ~40 `ipcMain.handle`
registrations accept any sender. There is no reachable path to a second `webContents`: one
`BrowserWindow`, `setWindowOpenHandler` denies everything, `will-navigate` is restricted to
the app origin, the CSP sets `frame-src`/`child-src`/`worker-src` to `'none'`, and no
`<webview>` exists. Extending the check would touch every IPC test's `call` helper for no
additional reachable protection, and those handlers all run through the S3 adapter and config
store, which validate every field at the boundary. Recommended if a second window is ever
added.

**5 — presign typing (reported).** `ipcMain.handle("object:presign", async (_event, request) …)`
is the one handler that does not annotate its payload `unknown`. It is still validated at
runtime by `normalizePresignRequest`, so this is a typing inconsistency rather than a hole.

### Verified clean, no change needed

- **Window security.** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
  `webSecurity: true`, `allowRunningInsecureContent: false`. Untouched.
- **Navigation and windows.** `will-navigate` is preventDefault-ed unless the target matches
  the app URL exactly (origin for the dev server, full href for `file:`);
  `setWindowOpenHandler` returns `{ action: "deny" }` unconditionally. External URLs go to
  `shell.openExternal` only after passing a filter that requires `http:`/`https:` and rejects
  any URL carrying a username or password.
- **Permissions.** Both `setPermissionRequestHandler` and `setPermissionCheckHandler` are
  installed and allow exactly one permission, `clipboard-sanitized-write`.
- **CSP.** `default-src 'self'; script-src 'self'` — no `unsafe-inline`, no `unsafe-eval`, no
  remote origins. `object-src`, `frame-src`, `child-src`, `worker-src`, `media-src` all
  `'none'`; `base-uri 'none'`; `form-action 'none'`. A build-time Vite plugin narrows
  `connect-src` from the dev-server websocket to `'self'` for packaged builds, and a test
  asserts the directives.
- **Preload surface.** Every one of the ~45 exposed methods is an explicit named function
  bound to a fixed channel. No raw `ipcRenderer`, no generic "invoke any channel" bridge, no
  channel name reaching the bridge from renderer input.
- **IPC input validation.** 44 of 46 handlers type their payload `unknown` and normalize
  before use; the other two normalize at runtime too.
- **Dangerous APIs.** No `eval`, no `new Function`, no dynamic `require`. `child_process` is
  used in exactly two main-process modules, always `spawn` with an argv array (never a shell
  string) and always a literal command name.
- **Path traversal.** Remote object keys become local paths only through
  `localRelativePathForKey` → `sanitizeLocalPathSegment`, which strips `..`, `/`, `\`,
  control characters and Windows reserved device names per segment.
- **Secrets.** No hardcoded keys, tokens or credentials anywhere in the repo or build output;
  no `.env`, `.pem` or `.key` files. Credentials go to Electron `safeStorage`, with a
  plaintext fallback gated behind explicit recorded consent, and `rendererConfig()` strips
  both secret fields before any snapshot crosses to the renderer.
- **Deep links / protocol handlers.** None registered — no
  `setAsDefaultProtocolClient`, no `open-url`, no custom `protocol` handler, and
  `second-instance` only focuses the existing window without parsing argv. Nothing to harden.

## Risky things I deliberately did not do

- **Did not restructure the controller/props architecture.** `useAppController` builds one
  large props object that flows `AppShell` → `AppWorkspace` → `Workspace`, and `AppWorkspace`
  subscribes to 15 store slices, so any of them re-renders the whole workspace. Fixing that
  means moving subscriptions down into the leaves that consume them — a redesign of how the
  workspace receives data, not hygiene, and the brief says behaviour stays identical. Worth
  doing as its own change with its own review.
- **Did not un-export 236 interfaces and type aliases** that no other module imports. They
  sit beside the single function whose parameter shape they describe, which is the documented
  local convention; removing `export` would be a 236-symbol diff with no runtime effect. The
  102 _functions and constants_ in the same situation were un-exported, because those are
  implementation leaking into the surface rather than documentation.
- **Did not collapse `components/dialogs` (127 files), `components/transfers` (101) or
  `components/chrome` (95) further.** What remains in them is genuinely multi-consumer; going
  further means merging modules that two or three siblings share, which trades one kind of
  coupling for another and needs a human call on where the seams belong.
- **Did not touch `components/ui/*`.** It is generated surface owned by the shadcn CLI via
  `components.json`; collapsing or renaming those files breaks `shadcn add`.
- **Did not consolidate `normalizeRequiredString` across `main/ipc` and `main/operations`.**
  The bodies match, but sharing one would create an ipc↔operations dependency in whichever
  direction it went. Each layer now has exactly one copy, which is the useful half of the
  win.
- **Did not re-run the 36 renderer merges that failed their own typecheck.** They are
  reverted and untouched; each needs a hand-written merge because of overlapping type names
  or aliased re-exports.
- **Did not verify the packaged AppImage launches locally.** `pnpm run verify:appimage`
  passes (the check that catches a removed packaging pin), but `pnpm run test:appimage`
  cannot run in this container — no FUSE, so the AppImage cannot mount. CI covers it: the
  `package` job installs `libfuse2` and runs the launch smoke test, and it is triggered for
  this branch because `pnpm-workspace.yaml` and `pnpm-lock.yaml` changed.
- **Did not run the MinIO/S3 integration suite locally.** It skips itself without
  `BUCKY_TEST_S3_*`, and no MinIO is reachable here. The `xml2js` override and the
  `commandExists` change are both outside the S3 path, but the suite is the honest place to
  confirm that — CI's `runtime` job runs it against podman MinIO over both HTTP and TLS.

## Verification

Every commit was gated on the full set — `lint`, `typecheck`, `typecheck:e2e`, the 3,211-case
unit suite, both production builds, and the 29-spec Playwright e2e run — all green, plus a
duplicate-declaration check after each mechanical merge. The dependency-override commit
additionally ran `package:appimage:prepared` and `verify:appimage`.
