# Development

[Back to Bucky](../README.md)

## Build from source

Bucky is a Rust workspace built with stable Rust (`rustup` keeps it current). On Linux it also
needs the development files for the libraries GPUI uses:

```sh
sudo pacman -S --needed base-devel cmake clang libxkbcommon libxkbcommon-x11 libxcb wayland vulkan-icd-loader fontconfig   # Arch, CachyOS
sudo dnf install gcc cmake clang libxkbcommon-devel libxkbcommon-x11-devel libxcb-devel wayland-devel vulkan-loader-devel fontconfig-devel   # RHEL
sudo apt install build-essential pkg-config cmake clang libxkbcommon-dev libxkbcommon-x11-dev libxcb1-dev libwayland-dev libvulkan-dev libfontconfig-dev   # Debian, Ubuntu
```

```sh
cargo run -p bucky              # debug build
cargo build --release -p bucky  # optimized build in target/release/bucky
```

Dependencies are compiled with optimizations even in debug builds, so `cargo run` stays usable.

## Layout

| Crate                | What it holds                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `crates/bucky-core`  | Everything that is not drawing: connection settings, credentials file, the S3 session, listings and sorting, selection, the transfer engine. No UI dependency; unit-tested on its own. |
| `crates/bucky`       | The GPUI application: window, sidebar, tabs, file list, dialogs, transfers panel.                             |

The UI is built with [GPUI Kit](https://gpui-kit.com) (`gpui-kit` crate). Network and disk work
runs on a small Tokio runtime owned by `bucky-core` (`bucky_core::spawn`); views await its
results from GPUI tasks.

## Checks

| Command                                       | What it runs                                         | Needs                             |
| --------------------------------------------- | ---------------------------------------------------- | --------------------------------- |
| `cargo fmt --all --check`                     | Formatting (`rustfmt.toml`)                          | —                                 |
| `cargo clippy --workspace --all-targets -- -D warnings` | Lints                                      | —                                 |
| `cargo test --workspace`                      | Unit tests; the S3 integration test skips itself     | —                                 |
| `scripts/garage-podman.sh test`               | Starts [Garage](https://garagehq.deuxfleurs.fr) in Podman and runs the S3 integration test against it | `podman`, `openssl`, `curl` |
| `scripts/garage-podman.sh test-tls`           | The same over HTTPS with a private CA (Caddy terminates TLS) | `podman`, `openssl`, `curl` |
| `scripts/package.sh`                          | Release build, then rpm, deb and Arch packages in `release/` | [`nfpm`](https://nfpm.goreleaser.com) |
| `scripts/verify-package.sh`                   | Checks the packages' contents and packaged binary    | `bsdtar`                          |

CI runs all of them. `scripts/garage-podman.sh up` keeps a Garage server running for manual testing
until Ctrl-C (`down` removes one left behind). It prints the endpoint and keys; in Bucky, pick
**Other S3-compatible** and use region `garage`.

The integration test (`crates/bucky-core/tests/integration.rs`) talks to any S3-compatible
endpoint you point it at:

| Variable                           | Required |
| ---------------------------------- | -------- |
| `BUCKY_TEST_S3_ENDPOINT`           | yes      |
| `BUCKY_TEST_S3_ACCESS_KEY`         | yes      |
| `BUCKY_TEST_S3_SECRET_KEY`         | yes      |
| `BUCKY_TEST_S3_BUCKET`             | yes      |
| `BUCKY_TEST_S3_REGION`             | no       |
| `BUCKY_TEST_S3_CUSTOM_CA_BUNDLE`   | no       |

It works under a unique prefix and deletes it at the end.

## UI tests

`cargo test` also runs GPUI Kit's headless windows (its `test-support` feature, a dev-dependency):
a test opens a real view, clicks and types, and checks what came of it, without a display. The tests
in `crates/bucky/src/dialogs.rs` show how. They fit dialogs and other small views; use them where a
slip would lose data.

## Driving the UI

To see a UI change in the real application, build with the `driver` feature: a debug
build then takes clicks and keys from a script and reports what is on screen (GPUI Kit's
`gpui_kit::driver`). Each line is one command and gets one line of JSON back:

```sh
printf '%s\n' 'click label:"Add a connection" nth=0' 'click label:"My storage"' 'type Demo' 'find label:"My storage"' \
  | GPUI_KIT_DRIVER=stdin cargo run -p bucky --features driver
```

Bucky quits when the script ends. With `GPUI_KIT_DRIVER=socket:<path>` it serves a Unix socket
until `quit` instead. The driver stays off in release builds and when the variable is unset.

| Command                                    | What it does                                                   |
| ------------------------------------------ | -------------------------------------------------------------- |
| `find <selector>`                          | Lists the matching elements: role, label, value, bounds, state |
| `click`, `move` `<target>`                 | Pointer input on an element or at window coordinates (`x y`)   |
| `drag <target> <target>`                   | Presses on the first target and releases on the second         |
| `key <keystroke>`, `type <text>`           | Keyboard input to the focused element                          |
| `wait <ms>`, `resize <width> <height>`     | Pauses the script; resizes the window                          |
| `quit`                                     | Closes Bucky                                                   |

A selector is `label:` (a button's text or tooltip, an input's placeholder), `role:` (`button`,
`textinput`, `menuitem`) or `id:`; `nth=0` picks the first when several elements match.

- Only GPUI Kit components are found: buttons, inputs, menu items. File-list rows are not, so
  point at them with coordinates.
- `screenshot` and `record` do not work on Linux. Capture the compositor's output instead, for
  example with `grim`.
- It is the real application, with your connections and keyring. Set `XDG_CONFIG_HOME`,
  `XDG_STATE_HOME` and `XDG_CACHE_HOME` to scratch directories to start empty.
- Without a desktop session, a headless compositor works if it provides a seat:
  `WLR_BACKENDS=headless WLR_RENDERER=pixman sway` does, Weston's headless backend does not.

## Releases

The version is `[workspace.package].version` in `Cargo.toml`; `scripts/release-version.sh` prints,
checks, bumps and writes it. The **Prepare Release** workflow bumps it, updates `CHANGELOG.md`
and opens a release PR; merging that PR runs **Publish Release**, which builds and verifies the
packages, signs them and adds them to the pacman, dnf and apt repositories at `pkgs.almeidx.dev`, then
publishes the GitHub release with `scripts/publish-release.sh`.
