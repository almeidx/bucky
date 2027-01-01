//! Add or edit a connection: provider, endpoint, keys. Keys are checked
//! against the provider before saving.

use std::path::PathBuf;

use bucky_core::config::{Connection, Provider};
use bucky_core::credentials::Credentials;
use bucky_core::error::{Error, ErrorKind};
use bucky_core::s3::normalize_endpoint;
use bucky_core::session::Session;
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::checkbox::Checkbox;
use gpui_kit::component::dialog::DialogId;
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::menu::{DropdownMenu, PopupMenuItem};
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::switch::Switch;
use gpui_kit::component::{ActiveTheme, Disableable, Sizable, StyledExt, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Context, Entity, IntoElement, ParentElement, Render, SharedString, Styled, Task, Window, div, px,
};

use crate::app_state::{AppState, KeyStore, SaveError};

/// What the form is doing. The fields can be changed only in `Editing` and `CheckFailed`.
enum Phase {
    /// With what kept the last attempt from being saved, or the saved keys from being read.
    Editing(Option<SharedString>),
    /// Save was pressed before the saved keys were read; it goes on once they are.
    WaitingForKeys {
        skip_check: bool,
    },
    Checking {
        _task: Task<()>,
    },
    /// The check failed; the user may still save.
    CheckFailed(String),
    /// The dialog can't be closed: the keys and the settings are written one after the other, and
    /// stopping in between leaves the new keys with the old settings, or no keys at all.
    Saving,
}

impl Phase {
    /// What to say while the fields can't be changed.
    fn progress(&self) -> Option<&'static str> {
        match self {
            Self::WaitingForKeys { .. } => Some("Reading the saved keys…"),
            Self::Checking { .. } => Some("Checking the connection…"),
            Self::Saving => Some("Saving…"),
            Self::Editing(_) | Self::CheckFailed(_) => None,
        }
    }

    /// The saved keys were read, or couldn't be because of `problem`. Returns the `skip_check` of
    /// the save that waited for them, if one did and can go on.
    fn keys_read(&mut self, problem: Option<SharedString>) -> Option<bool> {
        match (&*self, problem) {
            // Keys typed in full are on their way; the saved ones don't matter to them.
            (Self::Checking { .. } | Self::Saving, _) => None,
            (_, Some(problem)) => {
                *self = Self::Editing(Some(problem));
                None
            }
            (&Self::WaitingForKeys { skip_check }, None) => {
                *self = Self::Editing(None);
                Some(skip_check)
            }
            (Self::Editing(_) | Self::CheckFailed(_), None) => None,
        }
    }

    /// Back to editing after a failed save. Once the keyring has refused the keys, the user may
    /// pick a store.
    fn save_failed(error: SaveError, store_choice: &mut Option<KeyStore>) -> Self {
        let error = match error {
            SaveError::Keyring(error) => {
                *store_choice = Some(KeyStore::Keyring);
                error
            }
            SaveError::Other(error) => error,
        };
        Self::Editing(Some(error.message().to_owned().into()))
    }

    /// Give up what is under way, so that nothing is saved while the dialog fades out. Returns
    /// whether the dialog may close.
    fn cancel(&mut self) -> bool {
        match self {
            Self::Saving => false,
            Self::WaitingForKeys { .. } | Self::Checking { .. } => {
                *self = Self::Editing(None);
                true
            }
            Self::Editing(_) | Self::CheckFailed(_) => true,
        }
    }
}

/// The keys the connection had when the dialog opened.
enum SavedKeys {
    /// None: the connection is new.
    New,
    /// Can take as long as the keyring's unlock prompt stays open.
    Loading {
        _task: Task<()>,
    },
    Loaded(Credentials),
    /// None were saved, or they couldn't be read.
    Missing,
}

impl SavedKeys {
    /// The keys that what was typed in the key fields stands for.
    fn choose(&self, access: String, secret: String, token: String) -> Result<Keys, Blocked> {
        match (access.is_empty(), secret.is_empty(), self) {
            (false, false, _) => Ok(Keys::New(Credentials {
                access_key_id: access,
                secret_access_key: secret,
                session_token: (!token.is_empty()).then_some(token),
            })),
            (_, _, Self::Loading { .. }) => Err(Blocked::KeysLoading),
            (no_access, true, Self::Loaded(saved))
                if token.is_empty() && (no_access || access == saved.access_key_id) =>
            {
                Ok(Keys::Saved(saved.clone()))
            }
            (true, _, _) => Err(Blocked::Problem("Enter the access key ID.".into())),
            (false, true, _) => Err(Blocked::Problem("Enter the secret access key.".into())),
        }
    }
}

/// The keys to check, and whether they need saving.
#[derive(Debug, PartialEq)]
enum Keys {
    Saved(Credentials),
    New(Credentials),
}

/// Why the fields can't be submitted.
#[derive(Debug, PartialEq)]
enum Blocked {
    /// Not known before the saved keys are read.
    KeysLoading,
    Problem(SharedString),
}

pub struct ConnectionForm {
    /// The connection being edited, or a fresh one.
    connection: Connection,
    saved_keys: SavedKeys,
    name: Entity<InputState>,
    endpoint: Entity<InputState>,
    region: Entity<InputState>,
    access_key: Entity<InputState>,
    secret_key: Entity<InputState>,
    session_token: Entity<InputState>,
    bucket: Entity<InputState>,
    ca_bundle: Entity<InputState>,
    path_style: bool,
    show_advanced: bool,
    /// The store picked for new keys, once the keyring has refused them; until then there is
    /// nothing to pick and they go to the keyring.
    store_choice: Option<KeyStore>,
    phase: Phase,
    /// Known once `open` has opened the dialog.
    dialog: Option<DialogId>,
}

impl ConnectionForm {
    fn new(connection: Option<Connection>, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let saved = connection.is_some();
        let connection = connection.unwrap_or_else(|| Connection::new("", Provider::Aws));
        let field = |value: &str, placeholder: &str, window: &mut Window, cx: &mut Context<Self>| {
            let (value, placeholder) = (value.to_owned(), placeholder.to_owned());
            cx.new(|cx| InputState::new(window, cx).default_value(value).placeholder(placeholder))
        };
        let preset = connection.provider.preset();
        let name = field(&connection.name, "My storage", window, cx);
        let endpoint = field(&connection.endpoint, preset.endpoint_hint, window, cx);
        let region = field(&connection.region, preset.region, window, cx);
        let access_key = field("", "Access key ID", window, cx);
        let secret_key = cx.new(|cx| InputState::new(window, cx).masked(true).placeholder("Secret access key"));
        let session_token = field("", "Only for temporary credentials", window, cx);
        let bucket = field("", "Optional, for keys that can't list buckets", window, cx);
        let ca_bundle = field(
            &connection.ca_bundle.as_ref().map(|p| p.display().to_string()).unwrap_or_default(),
            "/path/to/ca.pem",
            window,
            cx,
        );
        name.update(cx, |state, cx| state.focus(window, cx));
        let saved_keys = if saved {
            let keys = AppState::global(cx).update(cx, |app, cx| app.load_keys(&connection, cx));
            let task = cx.spawn_in(window, async move |this, cx| {
                let read = keys.await;
                let _ = this.update_in(cx, |this, window, cx| this.keys_read(read, window, cx));
            });
            SavedKeys::Loading { _task: task }
        } else {
            SavedKeys::New
        };
        let show_advanced = connection.ca_bundle.is_some();
        Self {
            path_style: connection.path_style,
            connection,
            saved_keys,
            name,
            endpoint,
            region,
            access_key,
            secret_key,
            session_token,
            bucket,
            ca_bundle,
            show_advanced,
            store_choice: None,
            phase: Phase::Editing(None),
            dialog: None,
        }
    }

    fn keys_read(&mut self, read: Result<Option<Credentials>, Error>, window: &mut Window, cx: &mut Context<Self>) {
        let problem = match read {
            Ok(Some(keys)) => {
                self.show_saved_keys(&keys, window, cx);
                self.saved_keys = SavedKeys::Loaded(keys);
                None
            }
            Ok(None) => {
                self.saved_keys = SavedKeys::Missing;
                None
            }
            Err(error) => {
                self.saved_keys = SavedKeys::Missing;
                Some(error.message().to_owned().into())
            }
        };
        if let Some(skip_check) = self.phase.keys_read(problem) {
            self.submit(skip_check, window, cx);
        }
        cx.notify();
    }

    /// Show the saved access key, and that empty key fields keep the saved keys.
    fn show_saved_keys(&mut self, keys: &Credentials, window: &mut Window, cx: &mut Context<Self>) {
        let keep = "Leave empty to keep the saved key";
        self.access_key.update(cx, |state, cx| {
            if state.value().is_empty() {
                state.set_value(keys.access_key_id.clone(), window, cx);
            }
            state.set_placeholder(keep, window, cx);
        });
        self.secret_key.update(cx, |state, cx| state.set_placeholder(keep, window, cx));
    }

    fn value(input: &Entity<InputState>, cx: &App) -> String {
        input.read(cx).value().trim().to_owned()
    }

    fn set_provider(&mut self, provider: Provider, window: &mut Window, cx: &mut Context<Self>) {
        let (old, preset) = (self.connection.provider.preset(), provider.preset());
        self.connection.provider = provider;
        self.path_style = preset.path_style;
        self.endpoint.update(cx, |s, cx| s.set_placeholder(preset.endpoint_hint, window, cx));
        self.region.update(cx, |s, cx| {
            s.set_placeholder(preset.region, window, cx);
            // Connections saved by older builds carry their preset's region.
            if s.value().trim() == old.region {
                s.set_value("", window, cx);
            }
        });
        cx.notify();
    }

    /// Read the fields into a connection, its keys and the bucket to check them against.
    fn collect(&self, cx: &App) -> Result<(Connection, Keys, Option<String>), Blocked> {
        let mut connection = self.connection.clone();
        connection.name = Self::value(&self.name, cx);
        connection.endpoint = Self::value(&self.endpoint, cx);
        connection.region = Self::value(&self.region, cx);
        connection.path_style = self.path_style;
        let ca = Self::value(&self.ca_bundle, cx);
        connection.ca_bundle = (!ca.is_empty()).then(|| PathBuf::from(ca));
        let typed = Self::value(&self.bucket, cx);
        let probe = if typed.is_empty() {
            connection.pinned_buckets.first().cloned()
        } else {
            connection.pin(typed.clone());
            Some(typed)
        };
        if connection.name.is_empty() {
            connection.name = if connection.endpoint.is_empty() {
                connection.provider.preset().name.to_owned()
            } else {
                connection.endpoint_label()
            };
        }
        if connection.provider != Provider::Aws && connection.endpoint.is_empty() {
            return Err(Blocked::Problem("Enter the endpoint URL your provider gave you.".into()));
        }
        normalize_endpoint(&connection.endpoint).map_err(|e| Blocked::Problem(e.message().to_owned().into()))?;
        let keys = self.saved_keys.choose(
            Self::value(&self.access_key, cx),
            Self::value(&self.secret_key, cx),
            Self::value(&self.session_token, cx),
        )?;
        Ok((connection, keys, probe))
    }

    fn submit(&mut self, skip_check: bool, window: &mut Window, cx: &mut Context<Self>) {
        // Enter reaches this while the form is busy, too.
        if self.phase.progress().is_some() {
            return;
        }
        cx.notify();
        let (connection, keys, probe) = match self.collect(cx) {
            Ok(collected) => collected,
            Err(Blocked::KeysLoading) => {
                self.phase = Phase::WaitingForKeys { skip_check };
                return;
            }
            Err(Blocked::Problem(problem)) => {
                self.phase = Phase::Editing(Some(problem));
                return;
            }
        };
        if skip_check {
            self.save(connection, keys, window, cx);
            return;
        }
        let check = {
            let (Keys::Saved(keys) | Keys::New(keys)) = &keys;
            let (connection, keys) = (connection.clone(), keys.clone());
            bucky_core::spawn(async move { Session::new(&connection, keys)?.verify(probe.as_deref()).await })
        };
        let task = cx.spawn_in(window, async move |this, cx| {
            let checked = check.await;
            let _ = this.update_in(cx, |this, window, cx| match checked {
                Ok(()) => this.save(connection, keys, window, cx),
                Err(error) => {
                    this.phase = Phase::CheckFailed(explain(&error));
                    cx.notify();
                }
            });
        });
        self.phase = Phase::Checking { _task: task };
    }

    fn save(&mut self, connection: Connection, keys: Keys, window: &mut Window, cx: &mut Context<Self>) {
        let new_keys = match keys {
            Keys::Saved(_) => None,
            Keys::New(keys) => Some((keys, self.store_choice.unwrap_or(KeyStore::Keyring))),
        };
        let saved = AppState::global(cx).update(cx, |app, cx| app.save_connection(connection, new_keys, cx));
        self.phase = Phase::Saving;
        cx.notify();
        cx.spawn_in(window, async move |this, cx| {
            let result = saved.await;
            let _ = this.update_in(cx, |this, window, cx| match result {
                Ok(()) => this.close(window, cx),
                Err(error) => {
                    this.phase = Phase::save_failed(error, &mut this.store_choice);
                    cx.notify();
                }
            });
        })
        .detach();
    }

    /// Close this dialog, which need not be the one on top.
    fn close(&self, window: &mut Window, cx: &mut App) {
        if let Some(dialog) = self.dialog {
            window.close_dialog_by_id(dialog, cx);
        }
    }

    fn render_field(&self, label: &'static str, input: &Entity<InputState>, cx: &App) -> impl IntoElement {
        v_flex()
            .gap_1()
            .child(div().text_sm().text_color(cx.theme().muted_foreground).child(label))
            .child(Input::new(input).disabled(self.phase.progress().is_some()))
    }
}

/// Make the check's error actionable.
fn explain(error: &Error) -> String {
    let message = error.message().trim_end_matches('.');
    match error.kind() {
        ErrorKind::Credentials => format!("{message}. Check the access key, secret key and region."),
        ErrorKind::Network => format!("{message}. Check the endpoint URL and your network."),
        ErrorKind::AccessDenied => {
            format!("{message}. If this key is limited to certain buckets, enter one under Bucket.")
        }
        _ => format!("{message}."),
    }
}

impl Render for ConnectionForm {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        let provider = self.connection.provider;
        let progress = self.phase.progress();
        let busy = progress.is_some();
        let (problem, check_failure) = match &self.phase {
            Phase::Editing(problem) => (problem.clone(), None),
            Phase::CheckFailed(message) => (None, Some(message.clone())),
            _ => (None, None),
        };
        let this = cx.entity().downgrade();
        let provider_button = Button::new("provider")
            .label(provider.preset().name)
            .dropdown_caret(true)
            .w_full()
            .disabled(busy)
            .dropdown_menu(move |mut menu, _, _| {
                for choice in Provider::ALL {
                    let this = this.clone();
                    menu = menu.item(PopupMenuItem::new(choice.preset().name).checked(choice == provider).on_click(
                        move |_, window, cx| {
                            let _ = this.update(cx, |form, cx| form.set_provider(choice, window, cx));
                        },
                    ));
                }
                menu
            });

        v_flex()
            .gap_3()
            .child(
                h_flex()
                    .gap_3()
                    .child(
                        v_flex()
                            .flex_1()
                            .gap_1()
                            .child(div().text_sm().text_color(theme.muted_foreground).child("Provider"))
                            .child(provider_button),
                    )
                    .child(div().flex_1().child(self.render_field("Name", &self.name, cx))),
            )
            .child(
                h_flex()
                    .gap_3()
                    .child(div().flex_1().child(self.render_field("Endpoint", &self.endpoint, cx)))
                    .child(div().w_40().child(self.render_field("Region", &self.region, cx))),
            )
            .child(self.render_field("Access key ID", &self.access_key, cx))
            .child(self.render_field("Secret access key", &self.secret_key, cx))
            .child(self.render_field("Bucket", &self.bucket, cx))
            .child(
                h_flex().child(
                    Button::new("advanced")
                        .ghost()
                        .small()
                        .icon(if self.show_advanced { IconName::ChevronDown } else { IconName::ChevronRight })
                        .label("Advanced")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.show_advanced = !this.show_advanced;
                            cx.notify();
                        })),
                ),
            )
            .when(self.show_advanced, |this| {
                this.child(
                    Switch::new("path-style")
                        .checked(self.path_style)
                        .disabled(busy)
                        .label("Path-style URLs (endpoint/bucket instead of bucket.endpoint)")
                        .on_change(cx.listener(|this, checked: &bool, _, cx| {
                            this.path_style = *checked;
                            cx.notify();
                        })),
                )
                .child(self.render_field("Session token", &self.session_token, cx))
                .child(self.render_field(
                    "Extra trusted CA certificates (PEM file)",
                    &self.ca_bundle,
                    cx,
                ))
            })
            .when_some(self.store_choice, |this, store| {
                this.child(
                    Checkbox::new("file-store")
                        .checked(store == KeyStore::File)
                        .disabled(busy)
                        .label("Save the keys in a file only you can read (credentials.toml) instead")
                        .on_click(cx.listener(|this, checked: &bool, _, cx| {
                            this.store_choice = Some(if *checked { KeyStore::File } else { KeyStore::Keyring });
                            cx.notify();
                        })),
                )
            })
            .when_some(problem, |this, problem| this.child(div().text_sm().text_color(theme.danger).child(problem)))
            .when_some(check_failure, |this, message| {
                this.child(
                    v_flex()
                        .gap_1()
                        .p_2()
                        .rounded(theme.radius)
                        .bg(theme.danger.opacity(0.08))
                        .child(
                            div().text_sm().font_medium().text_color(theme.danger).child("The connection check failed"),
                        )
                        .child(div().text_sm().child(message)),
                )
            })
            .child(
                h_flex()
                    .pt_2()
                    .gap_2()
                    .child(div().flex_1().when_some(progress, |this, progress| {
                        this.child(
                            h_flex()
                                .gap_2()
                                .text_sm()
                                .text_color(theme.muted_foreground)
                                .child(Spinner::new().small())
                                .child(progress),
                        )
                    }))
                    .child(
                        Button::new("cancel").label("Cancel").disabled(matches!(self.phase, Phase::Saving)).on_click(
                            cx.listener(|this, _, window, cx| {
                                if this.phase.cancel() {
                                    this.close(window, cx);
                                }
                            }),
                        ),
                    )
                    .when(matches!(self.phase, Phase::CheckFailed(_)), |this| {
                        this.child(
                            Button::new("save-anyway")
                                .label("Save anyway")
                                .on_click(cx.listener(|this, _, window, cx| this.submit(true, window, cx))),
                        )
                    })
                    .child(
                        Button::new("save")
                            .primary()
                            .label(if matches!(self.saved_keys, SavedKeys::New) { "Connect" } else { "Save" })
                            .disabled(busy)
                            .on_click(cx.listener(|this, _, window, cx| this.submit(false, window, cx))),
                    ),
            )
    }
}

pub fn open(connection: Option<Connection>, window: &mut Window, cx: &mut App) {
    let title = if connection.is_some() { "Edit connection" } else { "Add a connection" };
    let form = cx.new(|cx| ConnectionForm::new(connection, window, cx));
    let dialog_form = form.clone();
    let dialog = window.open_dialog(cx, move |dialog, _, _| {
        let (enter_form, cancel_form) = (dialog_form.clone(), dialog_form.clone());
        dialog
            .title(title)
            .w(px(560.))
            // Enter saves like the button does; the form closes itself once saved.
            .on_ok(move |_, window, cx| {
                enter_form.update(cx, |form, cx| form.submit(false, window, cx));
                false
            })
            // Escape, the close button and a click outside.
            .on_cancel(move |_, _, cx| cancel_form.update(cx, |form, _| form.phase.cancel()))
            .child(dialog_form.clone())
    });
    form.update(cx, |form, _| form.dialog = Some(dialog));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn keys(access: &str, secret: &str, token: Option<&str>) -> Credentials {
        Credentials {
            access_key_id: access.into(),
            secret_access_key: secret.into(),
            session_token: token.map(Into::into),
        }
    }

    fn choose(saved: &SavedKeys, access: &str, secret: &str, token: &str) -> Result<Keys, Blocked> {
        saved.choose(access.into(), secret.into(), token.into())
    }

    fn loading() -> SavedKeys {
        SavedKeys::Loading { _task: Task::ready(()) }
    }

    fn asks_for(result: Result<Keys, Blocked>, field: &str) -> bool {
        matches!(result, Err(Blocked::Problem(problem)) if problem.contains(field))
    }

    #[test]
    fn untouched_key_fields_keep_the_saved_keys_whole() {
        let saved = keys("OLD", "old secret", Some("old token"));
        let loaded = SavedKeys::Loaded(saved.clone());
        assert_eq!(choose(&loaded, "", "", ""), Ok(Keys::Saved(saved.clone())));
        // The form fills in the saved access key itself.
        assert_eq!(choose(&loaded, "OLD", "", ""), Ok(Keys::Saved(saved)));
    }

    #[test]
    fn saved_keys_never_complete_other_ones() {
        let loaded = SavedKeys::Loaded(keys("OLD", "old secret", None));
        assert!(asks_for(choose(&loaded, "NEW", "", ""), "secret access key"));
        assert!(asks_for(choose(&loaded, "", "new secret", ""), "access key ID"));
        assert!(asks_for(choose(&loaded, "OLD", "", "new token"), "secret access key"));
    }

    #[test]
    fn keys_typed_in_full_are_used_whatever_is_saved() {
        let new = |token| Ok(Keys::New(keys("NEW", "new secret", token)));
        for saved in [SavedKeys::New, loading(), SavedKeys::Loaded(keys("NEW", "old", Some("t"))), SavedKeys::Missing] {
            assert_eq!(choose(&saved, "NEW", "new secret", ""), new(None));
            assert_eq!(choose(&saved, "NEW", "new secret", "token"), new(Some("token")));
        }
    }

    #[test]
    fn incomplete_keys_wait_for_the_saved_ones_only_while_those_load() {
        for (access, secret) in [("", ""), ("OLD", ""), ("", "new secret")] {
            assert_eq!(choose(&loading(), access, secret, ""), Err(Blocked::KeysLoading));
        }
        for saved in [SavedKeys::New, SavedKeys::Missing] {
            assert!(asks_for(choose(&saved, "", "", ""), "access key ID"));
            assert!(asks_for(choose(&saved, "NEW", "", ""), "secret access key"));
        }
    }

    fn checking() -> Phase {
        Phase::Checking { _task: Task::ready(()) }
    }

    #[test]
    fn a_save_that_waited_for_the_saved_keys_goes_on_once() {
        for skip_check in [false, true] {
            let mut phase = Phase::WaitingForKeys { skip_check };
            assert_eq!(phase.keys_read(None), Some(skip_check));
            // The form takes the save again, and nothing is left to go on with.
            assert!(phase.progress().is_none());
            assert_eq!(phase.keys_read(None), None);
        }
    }

    #[test]
    fn unreadable_keys_are_reported_unless_other_keys_are_on_their_way() {
        for mut phase in
            [Phase::Editing(None), Phase::WaitingForKeys { skip_check: false }, Phase::CheckFailed("rejected".into())]
        {
            assert_eq!(phase.keys_read(Some("locked".into())), None);
            assert_eq!(phase.keys_read(None), None);
            assert!(matches!(phase, Phase::Editing(Some(problem)) if problem == "locked"));
        }
        let mut phase = checking();
        assert_eq!(phase.keys_read(Some("locked".into())), None);
        assert!(matches!(phase, Phase::Checking { .. }));
        let mut phase = Phase::Saving;
        assert_eq!(phase.keys_read(Some("locked".into())), None);
        assert!(matches!(phase, Phase::Saving));
    }

    #[test]
    fn a_busy_form_takes_no_second_save() {
        for phase in [Phase::WaitingForKeys { skip_check: false }, checking(), Phase::Saving] {
            assert!(phase.progress().is_some());
        }
        for phase in [Phase::Editing(None), Phase::CheckFailed("rejected".into())] {
            assert!(phase.progress().is_none());
        }
    }

    #[test]
    fn closing_stops_everything_but_a_save() {
        for mut phase in [Phase::WaitingForKeys { skip_check: false }, checking()] {
            assert!(phase.cancel());
            assert!(phase.progress().is_none());
        }
        assert!(Phase::CheckFailed("rejected".into()).cancel());
        let mut saving = Phase::Saving;
        assert!(!saving.cancel());
        assert!(matches!(saving, Phase::Saving));
    }

    #[test]
    fn the_file_is_offered_once_the_keyring_has_refused() {
        let error = || Error::new(ErrorKind::Local, "refused");
        let mut store_choice = None;
        let phase = Phase::save_failed(SaveError::Other(error()), &mut store_choice);
        assert!(matches!(phase, Phase::Editing(Some(problem)) if problem == "refused"));
        assert_eq!(store_choice, None);
        let phase = Phase::save_failed(SaveError::Keyring(error()), &mut store_choice);
        assert!(matches!(phase, Phase::Editing(Some(problem)) if problem == "refused"));
        assert_eq!(store_choice, Some(KeyStore::Keyring));
        // A choice made is kept when something else fails.
        store_choice = Some(KeyStore::File);
        Phase::save_failed(SaveError::Other(error()), &mut store_choice);
        assert_eq!(store_choice, Some(KeyStore::File));
    }
}
