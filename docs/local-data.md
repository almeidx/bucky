# Local data and credentials

[Back to Bucky](../README.md)

## Credentials

Bucky encrypts saved credentials using the system's secure storage when available.
The encrypted credentials are stored with your connection settings in `config.toml`.
If secure storage is unavailable or encryption fails, Bucky requires your consent
before saving credentials in plaintext. Without consent, the save fails.

Older connections stored through `keytar` are read from the system keyring and migrated
to encrypted configuration storage when possible.

## Files

Bucky stores connection settings, session state, and logs locally:

| What                      | Path                                  |
| ------------------------- | ------------------------------------- |
| Connections and settings  | `$XDG_CONFIG_HOME/bucky/config.toml`  |
| Session state             | `$XDG_STATE_HOME/bucky/state.json`    |
| Partial download tracking | `$XDG_STATE_HOME/bucky/partials.json` |
| Logs                      | `$XDG_STATE_HOME/bucky/logs/`         |
| Temporary files           | `$XDG_RUNTIME_DIR/bucky/tmp/`         |

When an XDG variable is unset or isn't an absolute path, Bucky uses the app's user-data
directory for configuration and state, or the system temporary directory for temporary
files. A `bucky/` subdirectory is added in either case.

Directories use permissions `0700`; `config.toml` uses `0600`.

Activity keeps bounded previews and stores complete retained report results locally. See
[Transfer resources and history](transfer-resources.md) for retention, retry, and export behavior.
