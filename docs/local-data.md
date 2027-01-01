# Local data and credentials

[Back to Bucky](../README.md)

## Credentials

Bucky keeps each connection's access key and secret in the system keyring through the Secret
Service API (KWallet or GNOME Keyring on Linux). Each entry is labelled "Bucky: <connection name>"
and carries the attribute `url` = `bucky://connection/<connection id>`. Keys are never written to
`config.toml`.

When no keyring is available or it refuses the keys, the connection dialog says so and offers
to keep them in `credentials.toml` instead. That file is readable only by you (mode `0600`),
but it is plaintext. Choosing the keyring again for a connection removes its keys from the file.
Removing a connection deletes its keys from both places.

Bucky doesn't use a table or key in `credentials.toml` whose name it doesn't know, but keeps it in
the file. When it removes a connection's keys from the file, everything in that connection's entry
goes with them.

## Files

| What                                | Path                                        |
| ----------------------------------- | ------------------------------------------- |
| Connections and settings            | `$XDG_CONFIG_HOME/bucky/config.toml`        |
| Keys kept outside the keyring       | `$XDG_CONFIG_HOME/bucky/credentials.toml`   |
| Open tabs and panels                | `$XDG_STATE_HOME/bucky/session.json`        |
| Files downloaded to open them       | `$XDG_CACHE_HOME/bucky/open/`               |
| Files downloaded to drag them out   | `$XDG_CACHE_HOME/bucky/drag/`               |

Unset XDG variables fall back to `~/.config`, `~/.local/state` and `~/.cache`. Directories are
created with mode `0700` and files with `0600`; files are replaced atomically, so a crash never
leaves half a file behind.

The `open/` cache holds the files you opened from a bucket with another application, and the
`drag/` cache those you dragged out of the window, which are removed 15 minutes after they
were dropped. Bucky empties both the next time it starts.

### Settings

`config.toml` is plain TOML and safe to edit while Bucky is closed. Under `[settings]`:

| Key                  | Meaning                                                    | Default            |
| -------------------- | ---------------------------------------------------------- | ------------------ |
| `theme`              | `"system"`, `"light"` or `"dark"`                          | `"system"`         |
| `download_dir`       | Where **Download** saves files                             | your Downloads     |
| `parallel_transfers` | Files uploaded or downloaded at once, across all transfers | `4`                |
| `link_expiry`        | What **Copy link** opens with: the duration you last used  | 1 hour             |

Each `[[connections]]` entry holds the endpoint, region, path-style setting, an optional
`ca_bundle` (a PEM file with extra certificates to trust), buckets added by name, and regions
learned for buckets in other AWS regions.

## Upgrading from the Electron releases

Releases up to 0.1.0-alpha.20 were built with Electron and kept their files one level deeper, in
`$XDG_CONFIG_HOME/bucky/bucky/`. On first start, Bucky copies those connections into the new
`config.toml`. Their keys were encrypted with Chromium's key and cannot be read, so Bucky asks for
them again: open the connection's menu and choose **Edit…**. The old files are left in place; you
can delete `$XDG_CONFIG_HOME/bucky/bucky/` and the Chromium folders next to it once everything works.
