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

## Releases

The version is `[workspace.package].version` in `Cargo.toml`; `scripts/release-version.sh` prints,
checks, bumps and writes it. The **Prepare Release** workflow bumps it, updates `CHANGELOG.md`
and opens a release PR; merging that PR runs **Publish Release**, which builds and verifies the
packages, signs them and adds them to the pacman, dnf and apt repositories at `pkgs.almeidx.dev`, then
publishes the GitHub release with `scripts/publish-release.sh`.
