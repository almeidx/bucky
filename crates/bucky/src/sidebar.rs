//! Connections and their buckets, on the left of the window.

use bucky_core::config::{Connection, ThemeMode};
use bucky_core::error::ErrorKind;
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::menu::{ContextMenuExt, DropdownMenu, PopupMenuItem};
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{ActiveTheme, Icon, Sizable, StyledExt, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, ClickEvent, Context, InteractiveElement, IntoElement, MouseButton, ParentElement, SharedString,
    StatefulInteractiveElement, Styled, Window, div,
};

use crate::app_state::{AppState, Loadable};
use crate::browser::Location;
use crate::workspace::Workspace;
use crate::{connection_dialog, dialogs};

pub fn render(workspace: &Workspace, cx: &mut Context<Workspace>) -> impl IntoElement {
    let app = AppState::global(cx);
    let theme = cx.theme().clone();
    let active = workspace.active_location(cx);
    let app_state = app.read(cx);
    let connections = app_state.config.connections.clone();
    let theme_mode = app_state.config.settings.theme;

    let mut list = v_flex().gap_2();
    for connection in &connections {
        list = list.child(render_connection(connection, active.as_ref(), cx));
    }

    v_flex()
        .w_64()
        .h_full()
        .flex_shrink_0()
        .bg(theme.sidebar)
        .border_r_1()
        .border_color(theme.sidebar_border)
        .text_color(theme.sidebar_foreground)
        .child(
            h_flex()
                .h_10()
                .px_3()
                .gap_2()
                .child(div().flex_1().text_xs().font_semibold().text_color(theme.muted_foreground).child("CONNECTIONS"))
                .child(
                    Button::new("add-connection")
                        .ghost()
                        .xsmall()
                        .icon(IconName::Plus)
                        .tooltip("Add a connection")
                        .on_click(|_, window, cx| connection_dialog::open(None, window, cx)),
                ),
        )
        .child(div().id("connections").flex_1().min_h_0().overflow_y_scroll().px_2().pb_2().child(list))
        .child(
            h_flex().h_10().px_2().border_t_1().border_color(theme.sidebar_border).child(div().flex_1()).child(
                Button::new("theme")
                    .ghost()
                    .xsmall()
                    .icon(match theme_mode {
                        ThemeMode::System => IconName::SunMoon,
                        ThemeMode::Light => IconName::Sun,
                        ThemeMode::Dark => IconName::Moon,
                    })
                    .tooltip("Appearance")
                    .dropdown_menu(move |mut menu, _, _| {
                        for (mode, label) in [
                            (ThemeMode::System, "Match system"),
                            (ThemeMode::Light, "Light"),
                            (ThemeMode::Dark, "Dark"),
                        ] {
                            menu = menu.item(
                                PopupMenuItem::new(label)
                                    .checked(mode == theme_mode)
                                    .on_click(move |_, window, cx| crate::theme::set_mode(mode, window, cx)),
                            );
                        }
                        menu
                    }),
            ),
        )
}

fn render_connection(
    connection: &Connection,
    active: Option<&Location>,
    cx: &mut Context<Workspace>,
) -> impl IntoElement {
    let theme = cx.theme().clone();
    let app = AppState::global(cx);
    let state = app.read(cx);
    let runtime = state.runtime(&connection.id);
    let expanded = runtime.is_some_and(|r| r.expanded);
    let buckets = state.bucket_names(connection);
    let status = runtime.map(|r| r.buckets.clone()).unwrap_or_default();
    let key_problem = runtime.and_then(|r| r.key_problem.clone());
    let id = connection.id.clone();
    let subtitle: SharedString = connection.endpoint_label().into();

    let header = {
        let id = id.clone();
        let edit = connection.clone();
        let menu_id = id.clone();
        h_flex()
            .id(SharedString::from(format!("connection-{id}")))
            .h_8()
            .px_2()
            .gap_2()
            .rounded(theme.radius)
            .cursor_default()
            .hover(|s| s.bg(theme.sidebar_accent))
            .child(
                Icon::new(if expanded { IconName::ChevronDown } else { IconName::ChevronRight })
                    .xsmall()
                    .text_color(theme.muted_foreground),
            )
            .child(
                v_flex()
                    .flex_1()
                    .min_w_0()
                    .child(div().text_sm().font_medium().truncate().child(connection.name.clone()))
                    .child(div().text_xs().text_color(theme.muted_foreground).truncate().child(subtitle)),
            )
            .on_click(move |_, _, cx| {
                AppState::global(cx).update(cx, |app, cx| app.set_expanded(&id, !expanded, cx));
            })
            .context_menu(move |menu, _, _| {
                let (edit, refresh_id, pin_id, remove) = (edit.clone(), menu_id.clone(), menu_id.clone(), edit.clone());
                menu.item(
                    PopupMenuItem::new("Edit…")
                        .on_click(move |_, window, cx| connection_dialog::open(Some(edit.clone()), window, cx)),
                )
                .item(PopupMenuItem::new("Refresh bucket list").on_click(move |_, _, cx| {
                    AppState::global(cx).update(cx, |app, cx| {
                        app.runtime_mut(&refresh_id).buckets = Loadable::Idle;
                        app.set_expanded(&refresh_id, true, cx);
                    });
                }))
                .item(
                    PopupMenuItem::new("Add bucket by name…")
                        .on_click(move |_, window, cx| prompt_bucket(pin_id.clone(), window, cx)),
                )
                .separator()
                .item(
                    PopupMenuItem::new("Remove connection…")
                        .danger()
                        .on_click(move |_, window, cx| confirm_remove(remove.clone(), window, cx)),
                )
            })
    };

    let mut body = v_flex().pl_4();
    if expanded {
        let missing_keys = key_problem.is_some();
        match &status {
            Loadable::Loading if buckets.is_empty() => {
                body = body.child(
                    h_flex()
                        .h_7()
                        .px_2()
                        .gap_2()
                        .text_sm()
                        .text_color(theme.muted_foreground)
                        .child(Spinner::new().xsmall())
                        .child("Loading buckets…"),
                );
            }
            Loadable::Failed(error) => {
                let edit = connection.clone();
                let pin_id = id.clone();
                let denied = error.kind() == ErrorKind::AccessDenied;
                let message = if missing_keys {
                    "Enter the access keys to use this connection.".to_owned()
                } else if denied {
                    "This key can't list buckets. Add the ones you use by name.".to_owned()
                } else {
                    error.message().to_owned()
                };
                body = body.child(
                    v_flex()
                        .px_2()
                        .py_1()
                        .gap_1()
                        .child(div().text_xs().text_color(theme.muted_foreground).child(message))
                        .child(
                            h_flex()
                                .gap_1()
                                .when(missing_keys || error.kind() == ErrorKind::Credentials, |this| {
                                    this.child(
                                        Button::new(SharedString::from(format!("keys-{}", id)))
                                            .xsmall()
                                            .label("Enter keys…")
                                            .on_click(move |_, window, cx| {
                                                connection_dialog::open(Some(edit.clone()), window, cx)
                                            }),
                                    )
                                })
                                .when(denied, |this| {
                                    this.child(
                                        Button::new(SharedString::from(format!("pin-{}", id)))
                                            .xsmall()
                                            .label("Add bucket…")
                                            .on_click(move |_, window, cx| prompt_bucket(pin_id.clone(), window, cx)),
                                    )
                                }),
                        ),
                );
            }
            Loadable::Ready(_) if buckets.is_empty() => {
                body = body
                    .child(div().px_2().py_1().text_xs().text_color(theme.muted_foreground).child("No buckets yet."));
            }
            _ => {}
        }
        for bucket in buckets {
            let is_active = active.is_some_and(|l| l.connection_id == connection.id && l.bucket == bucket);
            let location = Location::root(connection.id.clone(), bucket.clone());
            let pinned = connection.pinned_buckets.contains(&bucket);
            let (open_tab, menu_location, unpin_id, unpin_bucket) =
                (location.clone(), location.clone(), connection.id.clone(), bucket.clone());
            let workspace = cx.entity().downgrade();
            let menu_workspace = workspace.clone();
            body = body.child(
                h_flex()
                    .id(SharedString::from(format!("bucket-{}-{bucket}", connection.id)))
                    .h_7()
                    .px_2()
                    .gap_2()
                    .rounded(theme.radius)
                    .text_sm()
                    .when(is_active, |this| this.bg(theme.sidebar_accent).text_color(theme.sidebar_accent_foreground))
                    .when(!is_active, |this| this.hover(|s| s.bg(theme.sidebar_accent)))
                    .child(Icon::new(IconName::Database).xsmall().text_color(theme.muted_foreground))
                    .child(div().flex_1().min_w_0().truncate().child(bucket.clone()))
                    .on_click(move |event: &ClickEvent, window, cx| {
                        let new_tab = event.modifiers().secondary(cx);
                        let _ = workspace.update(cx, |w, cx| w.open_location(location.clone(), new_tab, window, cx));
                    })
                    .on_mouse_down(MouseButton::Middle, {
                        let workspace = menu_workspace.clone();
                        move |_, window, cx| {
                            let _ = workspace.update(cx, |w, cx| w.open_location(open_tab.clone(), true, window, cx));
                        }
                    })
                    .context_menu(move |menu, _, _| {
                        let (workspace, location) = (menu_workspace.clone(), menu_location.clone());
                        let (unpin_id, unpin_bucket) = (unpin_id.clone(), unpin_bucket.clone());
                        menu.item(PopupMenuItem::new("Open in new tab").on_click(move |_, window, cx| {
                            let _ = workspace.update(cx, |w, cx| w.open_location(location.clone(), true, window, cx));
                        }))
                        .when(pinned, |menu| {
                            menu.item(PopupMenuItem::new("Remove from list").on_click(move |_, _, cx| {
                                AppState::global(cx)
                                    .update(cx, |app, cx| app.unpin_bucket(&unpin_id, &unpin_bucket, cx));
                            }))
                        })
                    }),
            );
        }
    }

    v_flex().child(header).when(expanded, |this| this.child(body))
}

fn prompt_bucket(connection_id: String, window: &mut Window, cx: &mut App) {
    dialogs::prompt_name(
        dialogs::NamePrompt {
            title: "Add bucket by name".into(),
            label: "Bucket name".into(),
            initial: String::new(),
            select_stem: false,
            confirm: "Add".into(),
            allow_slash: false,
            taken: Default::default(),
        },
        move |name, _, cx| {
            AppState::global(cx).update(cx, |app, cx| app.pin_bucket(&connection_id, name, cx));
        },
        window,
        cx,
    );
}

fn confirm_remove(connection: Connection, window: &mut Window, cx: &mut App) {
    let id = connection.id.clone();
    let title = format!("Remove “{}”?", connection.name);
    window.open_alert_dialog(cx, move |alert, _, _| {
        let id = id.clone();
        alert
            .title(title.clone())
            .description("Bucky forgets this connection and its saved keys. Nothing in the buckets changes.")
            .confirm()
            .ok_text("Remove")
            .ok_variant(gpui_kit::component::button::ButtonVariant::Danger)
            .on_ok(move |_, _, cx| {
                AppState::global(cx).update(cx, |app, cx| app.remove_connection(&id, cx));
                true
            })
    });
}
