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

#[derive(Clone, PartialEq)]
enum Phase {
    Editing,
    Checking,
    /// The check failed; the user may still save.
    CheckFailed(String),
    Saving,
}

pub struct ConnectionForm {
    /// The connection being edited, or a fresh one.
    connection: Connection,
    is_new: bool,
    /// Keys in use now, once loaded when editing; empty key fields keep them.
    existing_keys: Option<Credentials>,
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
    use_file_store: bool,
    keyring_failed: bool,
    phase: Phase,
    error: Option<SharedString>,
    _task: Option<Task<()>>,
}

impl ConnectionForm {
    fn new(connection: Option<Connection>, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let is_new = connection.is_none();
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
        let load_keys = (!is_new).then(|| {
            let keys = AppState::global(cx).update(cx, |app, cx| app.load_keys(&connection, cx));
            cx.spawn_in(window, async move |this, cx| {
                let loaded = keys.await;
                let _ = this.update_in(cx, |this, window, cx| match loaded {
                    Ok(Some(keys)) => this.keys_loaded(keys, window, cx),
                    Ok(None) => {}
                    Err(error) => {
                        this.error = Some(error.message().to_owned().into());
                        cx.notify();
                    }
                });
            })
        });
        let show_advanced = connection.ca_bundle.is_some();
        Self {
            path_style: connection.path_style,
            connection,
            is_new,
            existing_keys: None,
            name,
            endpoint,
            region,
            access_key,
            secret_key,
            session_token,
            bucket,
            ca_bundle,
            show_advanced,
            use_file_store: false,
            keyring_failed: false,
            phase: Phase::Editing,
            error: None,
            _task: load_keys,
        }
    }

    /// Show the saved access key; from now on, empty key fields keep the saved keys.
    fn keys_loaded(&mut self, keys: Credentials, window: &mut Window, cx: &mut Context<Self>) {
        let keep = "Leave empty to keep the saved key";
        self.access_key.update(cx, |state, cx| {
            if state.value().is_empty() {
                state.set_value(keys.access_key_id.clone(), window, cx);
            }
            state.set_placeholder(keep, window, cx);
        });
        self.secret_key.update(cx, |state, cx| state.set_placeholder(keep, window, cx));
        self.existing_keys = Some(keys);
        cx.notify();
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

    /// Read the fields into a connection, its keys (`None` keeps the saved
    /// ones) and the bucket to check them against, or explain what is missing.
    fn collect(&self, cx: &App) -> Result<(Connection, Option<Credentials>, Option<String>), String> {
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
            return Err("Enter the endpoint URL your provider gave you.".into());
        }
        normalize_endpoint(&connection.endpoint).map_err(|e| e.message().to_owned())?;
        let access = Self::value(&self.access_key, cx);
        let secret = Self::value(&self.secret_key, cx);
        let token = Self::value(&self.session_token, cx);
        let keys = match (access.is_empty(), secret.is_empty(), &self.existing_keys) {
            (true, true, Some(_)) if token.is_empty() => None,
            (_, true, Some(existing)) if access == existing.access_key_id && token.is_empty() => None,
            (false, false, _) => Some(Credentials {
                access_key_id: access,
                secret_access_key: secret,
                session_token: (!token.is_empty()).then_some(token),
            }),
            (true, _, _) => return Err("Enter the access key ID.".into()),
            (false, true, _) => return Err("Enter the secret access key.".into()),
        };
        if keys.is_none() && self.existing_keys.is_none() {
            return Err("Enter the access keys.".into());
        }
        Ok((connection, keys, probe))
    }

    /// Enter in any field: the same as Save, unless a check or save is running.
    fn submit_from_enter(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if !matches!(self.phase, Phase::Checking | Phase::Saving) {
            self.submit(false, window, cx);
        }
    }

    fn submit(&mut self, skip_check: bool, window: &mut Window, cx: &mut Context<Self>) {
        let (connection, keys, probe) = match self.collect(cx) {
            Ok(collected) => collected,
            Err(message) => {
                self.error = Some(message.into());
                cx.notify();
                return;
            }
        };
        self.error = None;
        let check_keys = keys.clone().or_else(|| self.existing_keys.clone());
        let check = match (skip_check, check_keys) {
            (false, Some(keys)) => {
                let connection = connection.clone();
                Some(bucky_core::spawn(async move { Session::new(&connection, keys)?.verify(probe.as_deref()).await }))
            }
            _ => None,
        };
        let app = AppState::global(cx);
        self.phase = if check.is_some() { Phase::Checking } else { Phase::Saving };
        cx.notify();
        let store = if self.use_file_store { KeyStore::File } else { KeyStore::Keyring };
        self._task = Some(cx.spawn_in(window, async move |this, cx| {
            if let Some(check) = check
                && let Err(error) = check.await
            {
                let _ = this.update(cx, |this, cx| {
                    this.phase = Phase::CheckFailed(explain(&error));
                    cx.notify();
                });
                return;
            }
            let saved = this
                .update(cx, |this, cx| {
                    this.phase = Phase::Saving;
                    cx.notify();
                    app.update(cx, |app, cx| app.save_connection(connection, keys.map(|k| (k, store)), cx))
                })
                .ok();
            let Some(saved) = saved else { return };
            let result = saved.await;
            let _ = this.update_in(cx, |this, window, cx| match result {
                Ok(()) => window.close_dialog(cx),
                Err(error) => {
                    let error = match error {
                        SaveError::Keyring(error) => {
                            this.keyring_failed = true;
                            error
                        }
                        SaveError::Other(error) => error,
                    };
                    this.phase = Phase::Editing;
                    this.error = Some(error.message().to_owned().into());
                    cx.notify();
                }
            });
        }));
    }

    fn render_field(label: &'static str, input: &Entity<InputState>, cx: &App) -> impl IntoElement {
        v_flex()
            .gap_1()
            .child(div().text_sm().text_color(cx.theme().muted_foreground).child(label))
            .child(Input::new(input))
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
        let busy = matches!(self.phase, Phase::Checking | Phase::Saving);
        let this = cx.entity().downgrade();
        let provider_button = Button::new("provider")
            .label(provider.preset().name)
            .dropdown_caret(true)
            .w_full()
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
                    .child(div().flex_1().child(Self::render_field("Name", &self.name, cx))),
            )
            .child(
                h_flex()
                    .gap_3()
                    .child(div().flex_1().child(Self::render_field("Endpoint", &self.endpoint, cx)))
                    .child(div().w_40().child(Self::render_field("Region", &self.region, cx))),
            )
            .child(Self::render_field("Access key ID", &self.access_key, cx))
            .child(Self::render_field("Secret access key", &self.secret_key, cx))
            .child(Self::render_field("Bucket", &self.bucket, cx))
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
                        .label("Path-style URLs (endpoint/bucket instead of bucket.endpoint)")
                        .on_change(cx.listener(|this, checked: &bool, _, cx| {
                            this.path_style = *checked;
                            cx.notify();
                        })),
                )
                .child(Self::render_field("Session token", &self.session_token, cx))
                .child(Self::render_field(
                    "Extra trusted CA certificates (PEM file)",
                    &self.ca_bundle,
                    cx,
                ))
            })
            .when(self.keyring_failed, |this| {
                this.child(
                    Checkbox::new("file-store")
                        .checked(self.use_file_store)
                        .label("Save the keys in a file only you can read (credentials.toml) instead")
                        .on_click(cx.listener(|this, checked: &bool, _, cx| {
                            this.use_file_store = *checked;
                            cx.notify();
                        })),
                )
            })
            .when_some(self.error.clone(), |this, error| {
                this.child(div().text_sm().text_color(theme.danger).child(error))
            })
            .when_some(
                match &self.phase {
                    Phase::CheckFailed(message) => Some(message.clone()),
                    _ => None,
                },
                |this, message| {
                    this.child(
                        v_flex()
                            .gap_1()
                            .p_2()
                            .rounded(theme.radius)
                            .bg(theme.danger.opacity(0.08))
                            .child(
                                div()
                                    .text_sm()
                                    .font_medium()
                                    .text_color(theme.danger)
                                    .child("The connection check failed"),
                            )
                            .child(div().text_sm().child(message)),
                    )
                },
            )
            .child(
                h_flex()
                    .pt_2()
                    .gap_2()
                    .child(div().flex_1().when(busy, |this| {
                        this.child(
                            h_flex()
                                .gap_2()
                                .text_sm()
                                .text_color(theme.muted_foreground)
                                .child(Spinner::new().small())
                                .child(if self.phase == Phase::Checking {
                                    "Checking the connection…"
                                } else {
                                    "Saving…"
                                }),
                        )
                    }))
                    .child(Button::new("cancel").label("Cancel").on_click(|_, window, cx| window.close_dialog(cx)))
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
                            .label(if self.is_new { "Connect" } else { "Save" })
                            .disabled(busy)
                            .on_click(cx.listener(|this, _, window, cx| this.submit(false, window, cx))),
                    ),
            )
    }
}

pub fn open(connection: Option<Connection>, window: &mut Window, cx: &mut App) {
    let title = if connection.is_some() { "Edit connection" } else { "Add a connection" };
    let form = cx.new(|cx| ConnectionForm::new(connection, window, cx));
    window.open_dialog(cx, move |dialog, _, _| {
        let enter_form = form.clone();
        dialog
            .title(title)
            .w(px(560.))
            // Enter saves like the button does; the form closes itself once saved.
            .on_ok(move |_, window, cx| {
                enter_form.update(cx, |form, cx| form.submit_from_enter(window, cx));
                false
            })
            .child(form.clone())
    });
}
