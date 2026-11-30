# Development

[Back to Bucky](../README.md)

## Build from source

Use the Node version in [`.node-version`](../.node-version) and the pnpm version in
[`package.json`](../package.json)'s `packageManager` field.

```sh
pnpm install
pnpm dev                    # Vite dev server + Electron, with renderer reload
pnpm run package:linux      # full build -> release/*.rpm, release/*.pkg.tar.xz
```

Packaging needs `rpmbuild` (`rpm-tools` on Arch, `rpm-build` on Fedora) and `bsdtar`
(`libarchive`). `release/linux-unpacked/bucky` runs the packaged app without installing it.

## Testing matrix

| Command                                | What it runs                                                                          | Needs                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `pnpm test`                            | Unit tests (`vitest run`)                                                             | —                                               |
| `pnpm run coverage`                    | Unit tests with coverage                                                              | —                                               |
| `pnpm run check`                       | lint + typecheck + typecheck:e2e + unit tests (the merge gate)                        | —                                               |
| `pnpm run check:static`                | lint + both typechecks, no tests                                                      | —                                               |
| `pnpm run test:silo` / `test:silo:tls` | Silo (MinIO fork) in Podman + the integration suite against it (TLS variant included) | `podman`; `openssl` for the TLS variant         |
| `pnpm run test:e2e`                    | Playwright-driven Electron e2e smoke tests                                            | built `dist/` bundles; `xvfb` on headless Linux |
| `pnpm run test:integration`            | Integration suite against an S3 endpoint you provide                                  | `BUCKY_TEST_S3_*` env vars, below               |
| `pnpm run package:linux`               | Full build + rpm and pacman packaging                                                 | `rpmbuild`, `bsdtar`                            |
| `pnpm run fmt`                         | `oxfmt --write` + `oxlint --fix` (also formats Markdown/JSON/YAML)                    | —                                               |

For a targeted flaky-test investigation, repeat the selected tests without changing CI defaults:

```bash
pnpm test --project=renderer-mocked src/renderer/src/features/workspace/AppShell.test.tsx --repeats=20
# Optionally narrow further with -t 'part of the test name'.
```

Vitest's `--repeats=20` runs each test once plus 20 repetitions, even when it passes; any failed
repetition fails the test. A per-test `repeats` option takes precedence. Keep a file filter so this does not repeat
the entire suite. Repetitions exercise the test hooks, but do not restart the process or replace
running related files together when investigating shared module state. Preserve the projects'
isolation settings and fix the cause of a flake instead of hiding it with retries.

For local performance experiments, use a bounded selection with
`pnpm exec vitest doctor src/shared/ src/renderer/src/features/workspace/`. Doctor runs multiple
alternative configurations; its recommendations still need validation against the full suite
and the renderer isolation rules in [AGENTS.md](../AGENTS.md).

Compare repeated local runs with `pnpm test <file-filter> --fsModuleCache` and
`pnpm test <file-filter> --fsModuleCache=false`, including an untimed cache-priming run.
The optional filesystem cache lives under `node_modules`; `pnpm exec vitest --clearCache`
clears it. Vitest invalidates cached transforms for source and lockfile changes, but external
transform inputs (for example, TypeScript or plugin settings) may need an explicit cache clear.
Clear it after changing those inputs and when investigating unexpected cached behavior.

`pnpm run test:integration` talks to a real S3-compatible endpoint you point it at:

| Variable                   | Required |
| -------------------------- | -------- |
| `BUCKY_TEST_S3_ENDPOINT`   | yes      |
| `BUCKY_TEST_S3_ACCESS_KEY` | yes      |
| `BUCKY_TEST_S3_SECRET_KEY` | yes      |
| `BUCKY_TEST_S3_BUCKET`     | yes      |

`pnpm run test:silo` / `test:silo:tls` set these for you against a local Podman container, so
you don't need to provide them yourself for that path. See [AGENTS.md](../AGENTS.md) for the full
environment variable reference, including optional integration knobs, e2e mock switches, and
packaging/debug knobs.

## Download directory containment

Directory downloads resolve the selected root once and retain that location across retries.
Selecting a root that is itself a symlink is supported. Below that root, Bucky rejects symlink
directories, checks directory identities at transfer boundaries, and creates missing directories
one component at a time. These checks run before staging or reading an object body and again
before finalization and transfer cancellation cleanup.

These checks detect existing symlink traversal and directory replacements observed at those
boundaries. Node's path-based filesystem APIs still leave check-to-use windows when another
local process concurrently replaces directories; they do not provide the guarantees of native
directory-relative operations. Remote S3 keys cannot create local symlinks themselves.
