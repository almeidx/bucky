# AGENTS.md

Instructions for coding agents working in this repository.

- [README.md](README.md): product overview and getting started.
- [Development](docs/development.md): build, test, and release commands.
- [Local data and credentials](docs/local-data.md): storage behavior and file locations.
- [Troubleshooting](docs/troubleshooting.md): common user problems.

## Product documentation

Describe Bucky as a **browser for S3-compatible object storage**. Lead with what users can
do: browse, search, upload, download, organize, check sizes, and share objects. Keep current
Linux support brief. Put Rust, GPUI, build, packaging, and platform internals in
technical documentation when relevant. Keep the README concise and link to detailed guides.
Verify feature claims against the implementation; provider presets do not guarantee every
provider supports every operation.

## Workspace layout

Two crates, built with stable Rust (edition 2024):

- **`crates/bucky-core`** — no UI dependency. Connection settings (`config.rs`), app
  directories and private atomic writes (`paths.rs`), the open tabs, which is in front and which
  connection the sidebar shows (`tabs.rs`), the plaintext-credentials fallback
  (`credentials.rs`), S3 clients (`s3.rs`), object permissions (`acl.rs`) and every S3 request
  the app makes (`session.rs`), when to fetch a connection's bucket list and what to show meanwhile
  (`bucket_list.rs`), listing sort/filter and key-path helpers (`listing.rs`), row
  selection (`selection.rs`), the transfer engine (`transfers.rs`, which also reports the folders
  each job changed), the names its running jobs write to, so that no two take the same one
  (`claims.rs`), what a drag out of the window may hand to other applications
  (`drag_out.rs`), user-facing error classification (`error.rs`), and text formatting
  (`format.rs`). It owns a small Tokio runtime; `bucky_core::spawn` starts work there and returns
  a future, awaitable from any executor, that yields its `Result`.
- **`crates/bucky`** — the GPUI application on GPUI Kit: `workspace.rs` (window, tabs, status
  bar), `sidebar.rs` (connections, buckets, bucket create/delete), `browser.rs` (one tab:
  listing, selection, commands, drag-to-move), `drag_out.rs` (dragging rows out of the window:
  the cache downloads behind it), `properties.rs` (object info and metadata/tag editing),
  `connection_dialog.rs`, `dialogs.rs`, `transfers_ui.rs` (the transfer list and `start_job`),
  `app_state.rs` (connections, sessions), `keyring.rs` (system keyring entries), `actions.rs`
  (every command and its key binding).

## Verification

The merge gate is `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`
and `cargo test --workspace`. Know what it does **not** cover:

- The S3 integration test skips itself without the `BUCKY_TEST_S3_*` variables. Run
  `scripts/garage-podman.sh test` (and `test-tls`) for real S3 coverage.
- Packaging is separate: `scripts/package.sh` (needs `nfpm`) then `scripts/verify-package.sh`.
- Only the confirmations and the name prompt in `dialogs.rs` have UI tests, in headless windows
  ([UI tests](docs/development.md#ui-tests)). Check other UI changes by running the app: a debug
  build with `--features driver` takes clicks and keys from a script and answers queries about what
  is on screen (see [Driving the UI](docs/development.md#driving-the-ui)). On KDE, use a nested KWin
  session so tests do not touch the desktop you are working in.

## Rules

- `bucky-core` never depends on GPUI or the UI crate. Logic that can be tested without a window
  (sorting, selection, naming, transfer behavior) belongs there, with unit tests.
- Never block the UI thread on the network or disk: run session work through
  `app_state::with_session` (or `bucky_core::spawn`) and await it from a GPUI task
  (`cx.spawn` / `cx.spawn_in`); start transfers with `transfers_ui::start_job`.
- GPUI Kit keeps its own API stable across 1.x, but the GPUI it re-exports is still 0.x and
  moves with Kit minor releases. Read the real signature in the pinned sources
  (`~/.cargo/registry/src/*/gpui-component-<version>`, `gpui-base-*`, `gpui-0.*`,
  `gpui_platform_linux-*`) before using an API; do not translate React, older GPUI, or Zed code
  by analogy. Depend on `gpui-kit` only.
- Icons are embedded selectively: an `IconName` you use must be listed in `icon_assets!` in
  `crates/bucky/src/assets.rs`, or it renders as nothing.
- A command is an action in `actions.rs` with its key binding; toolbar buttons, menus and keys
  dispatch the same action. File-list keys are bound in the `FileList` key context.
- Inside a listener (`cx.listener`) for an entity, do not `update` that same entity again
  through a weak handle: GPUI panics on re-entrant updates. Call the method on `self` instead.
- Dialogs with inputs: an input passes Enter on to the dialog's `Confirm`, which closes the dialog
  unless `on_ok` returns `false`. Give every such dialog an `on_ok` that submits and returns
  `false`, don't submit on the input's `PressEnter` as well, and make the submit idempotent: a
  second Enter can come before the dialog is drawn as closing.
- Errors shown to users come from `bucky_core::error::Error`, which classifies SDK failures
  (credentials, access, network, region). Do not show raw SDK error strings.

## Environment variables

| Variable                                                              | Consumer                         | Purpose                                         |
| --------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------- |
| `BUCKY_TEST_S3_ENDPOINT` / `_ACCESS_KEY` / `_SECRET_KEY` / `_BUCKET`  | `crates/bucky-core/tests/integration.rs` | integration-test target; all four required |
| `BUCKY_TEST_S3_REGION` / `_CUSTOM_CA_BUNDLE`                          | same                             | optional integration knobs                      |
| `BUCKY_GARAGE_TLS`, `_PORT`, `_POD`, `_IMAGE`, `_PROXY_IMAGE`, `_KEEP`, `_READY_ATTEMPTS` | `scripts/garage-podman.sh` | Podman Garage harness tuning |
| `PACKAGE_VERSION`                                                     | `packaging/nfpm.yaml`            | package version; `scripts/package.sh` sets it   |
| `TAG`, `RELEASE_COMMIT`, `PRERELEASE`                                 | `scripts/publish-release.sh`     | release being published                         |
