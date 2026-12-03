//! Access keys in the system keyring: one entry per connection, found by its
//! `url` attribute and labelled "Bucky: <connection name>".
//!
//! On Linux this talks to the Secret Service through oo7 directly: GPUI's
//! credentials API there labels every entry "zed-github-account" and only finds
//! entries with that label. Elsewhere GPUI's API is used as is.

use gpui_kit::{App, Result, Task};

/// A stored entry: the user name (access key id) and the secret.
pub type Entry = (String, Vec<u8>);

fn url(connection_id: &str) -> String {
    format!("bucky://connection/{connection_id}")
}

/// The label people see in KWallet Manager or Seahorse.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn label(connection_name: &str) -> String {
    format!("Bucky: {connection_name}")
}

/// The user name and secret stored for a connection. On Linux, an entry with
/// another label (written by an older build, or before a rename) is relabelled.
#[cfg(target_os = "linux")]
pub fn read(connection_id: &str, connection_name: &str, cx: &App) -> Task<Result<Option<Entry>>> {
    let (url, label) = (url(connection_id), label(connection_name));
    cx.background_executor().spawn(async move {
        let keyring = oo7::Keyring::new().await?;
        keyring.unlock().await?;
        for item in keyring.search_items(&[("url", url.as_str())]).await? {
            let Some(username) = item.attributes().await?.remove("username") else { continue };
            item.unlock().await?;
            let secret = item.secret().await?.to_vec();
            if item.label().await.ok().as_deref() != Some(label.as_str()) {
                let _ = item.set_label(&label).await;
            }
            return Ok(Some((username, secret)));
        }
        Ok(None)
    })
}

/// Store `username` and `secret` for a connection, replacing whatever was there.
#[cfg(target_os = "linux")]
pub fn write(
    connection_id: &str,
    connection_name: &str,
    username: &str,
    secret: Vec<u8>,
    cx: &App,
) -> Task<Result<()>> {
    let (url, label, username) = (url(connection_id), label(connection_name), username.to_owned());
    cx.background_executor().spawn(async move {
        let keyring = oo7::Keyring::new().await?;
        keyring.unlock().await?;
        // A new access key id is a new set of attributes; drop the old entry so only one remains.
        keyring.delete(&[("url", url.as_str())]).await?;
        keyring.create_item(&label, &[("url", url.as_str()), ("username", username.as_str())], secret, true).await?;
        Ok(())
    })
}

#[cfg(target_os = "linux")]
pub fn delete(connection_id: &str, cx: &App) -> Task<Result<()>> {
    let url = url(connection_id);
    cx.background_executor().spawn(async move {
        let keyring = oo7::Keyring::new().await?;
        keyring.unlock().await?;
        keyring.delete(&[("url", url.as_str())]).await?;
        Ok(())
    })
}

#[cfg(not(target_os = "linux"))]
pub fn read(connection_id: &str, _connection_name: &str, cx: &App) -> Task<Result<Option<Entry>>> {
    cx.read_credentials(&url(connection_id))
}

#[cfg(not(target_os = "linux"))]
pub fn write(
    connection_id: &str,
    _connection_name: &str,
    username: &str,
    secret: Vec<u8>,
    cx: &App,
) -> Task<Result<()>> {
    cx.write_credentials(&url(connection_id), username, &secret)
}

#[cfg(not(target_os = "linux"))]
pub fn delete(connection_id: &str, cx: &App) -> Task<Result<()>> {
    cx.delete_credentials(&url(connection_id))
}
