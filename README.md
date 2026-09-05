# Bucky

Bucky is a Linux-first desktop browser for S3-compatible object storage — an Electron app for
browsing, uploading, downloading, and managing buckets across AWS S3 and S3-compatible providers.

> **Alpha status.** Bucky is alpha software. Expect rough edges and incomplete provider coverage
> while the project matures.

<!-- screenshot: add one here once the UI has settled -->

## Supported providers

Bucky ships built-in connection templates for:

- AWS S3
- Cloudflare R2
- MinIO / custom
- Backblaze B2 S3
- Wasabi
- DigitalOcean Spaces
- Tigris

Anything else that speaks the S3 API works through the **Custom S3-compatible** template — you
set the endpoint, region, and addressing style yourself.

## Install (AppImage)

Releases are published as a single Linux x86_64 AppImage on the
[GitHub Releases page](https://github.com/almeidx/bucky/releases). There is no other platform or
architecture target right now.

1. Download `Bucky-<version>-x86_64.AppImage` from the latest release.
2. Make it executable: `chmod +x Bucky-*.AppImage`
3. Run it: `./Bucky-*.AppImage`

AppImages mount themselves via FUSE at launch, so the host needs `libfuse2` (renamed to
`libfuse2t64` on Ubuntu 24.04+/Debian 13+). If it's missing, install one of:

```sh
sudo apt-get install -y libfuse2t64 || sudo apt-get install -y libfuse2
```

## Where your data lives

Bucky stores connection metadata, run state, and logs under the XDG base directories, falling
back to Electron's `userData` path when `XDG_CONFIG_HOME` / `XDG_STATE_HOME` are unset or not an absolute path:

| What                           | Path                                 |
| ------------------------------ | ------------------------------------ |
| Config (connections, settings) | `$XDG_CONFIG_HOME/bucky/config.toml` |
| State                          | `$XDG_STATE_HOME/bucky/state.json`   |
| Logs                           | `$XDG_STATE_HOME/bucky/logs/`        |

Directories are created mode `0700`; `config.toml` is written mode `0600`.

**Credentials**: access keys and secret keys are stored in your OS keyring (via the optional
`keytar` dependency) whenever a working Secret Service / keyring backend is available. **If the
keyring is unavailable, or storing a secret in it errors, Bucky requires your explicit consent
before writing that secret in plaintext inside `config.toml`**. A consented plaintext record carries
a `disclosureAcceptedAt` timestamp; without consent, the save fails and no plaintext credential is
written.

## Build from source

Requires Node `26.5.0` (see `.node-version`) and pnpm `11.17.0` (`corepack enable` will pick up
the version pinned in `package.json`'s `packageManager` field).

```sh
pnpm install
pnpm dev                    # Vite dev server + Electron, with renderer reload
pnpm run package:appimage   # full build -> release/*.AppImage
```

Running a packaged AppImage needs the same `libfuse2`/`libfuse2t64` package noted above.

## Testing matrix

| Command                                  | What it runs                                                              | Needs                                           |
| ---------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------- |
| `pnpm test`                              | Unit tests (`vitest run`)                                                 | —                                               |
| `pnpm run coverage`                      | Unit tests with coverage                                                  | —                                               |
| `pnpm run check`                         | lint + typecheck + typecheck:e2e + unit tests (the merge gate)            | —                                               |
| `pnpm run check:static`                  | lint + both typechecks, no tests                                          | —                                               |
| `pnpm run test:minio` / `test:minio:tls` | MinIO in Podman + the integration suite against it (TLS variant included) | `podman`; `openssl` for the TLS variant         |
| `pnpm run test:e2e`                      | Playwright-driven Electron e2e smoke tests                                | built `dist/` bundles; `xvfb` on headless Linux |
| `pnpm run test:integration`              | Integration suite against an S3 endpoint you provide                      | `BUCKY_TEST_S3_*` env vars, below               |
| `pnpm run package:appimage`              | Full build + AppImage packaging                                           | `libfuse2`/`libfuse2t64` to run the result      |
| `pnpm run fmt`                           | `oxfmt --write` + `oxlint --fix` (also formats Markdown/JSON/YAML)        | —                                               |

For a targeted flaky-test investigation, repeat the selected tests without changing CI defaults:

```bash
pnpm test --project=renderer-mocked src/renderer/src/components/app/AppShell.test.tsx --repeats=20
# Optionally narrow further with -t 'part of the test name'.
```

Vitest's `--repeats=20` runs each test once plus 20 repetitions, even when it passes; any failed
repetition fails the test. A per-test `repeats` option takes precedence. Keep a file filter so this does not repeat
the entire suite. Repetitions exercise the test hooks, but do not restart the process or replace
running related files together when investigating shared module state. Preserve the projects'
isolation settings and fix the cause of a flake instead of hiding it with retries.

For local performance experiments, use a bounded selection with
`pnpm exec vitest doctor src/shared/ src/renderer/src/components/app/`. Doctor runs multiple
alternative configurations; its recommendations still need validation against the full suite
and the renderer isolation rules in [AGENTS.md](AGENTS.md).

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

`pnpm run test:minio` / `test:minio:tls` set these for you against a local Podman container, so
you don't need to provide them yourself for that path. See [AGENTS.md](AGENTS.md) for the full
environment variable reference, including optional integration knobs, e2e mock switches, and
packaging/debug knobs.

## License

Bucky is licensed under [GPL-3.0-only](LICENSE). If you received a Bucky binary, you're entitled
to its corresponding source; this repository is that source — see "Build from source" above to
build it yourself.
