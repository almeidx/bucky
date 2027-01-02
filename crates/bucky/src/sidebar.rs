//! Connections and their buckets, on the left of the window.

use std::collections::HashMap;

use bucky_core::bucket_list::BucketList;
use bucky_core::config::{Connection, ThemeMode};
use bucky_core::error::ErrorKind;
use bucky_core::transfers::BucketDeletion;
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::menu::{ContextMenuExt, DropdownMenu, PopupMenu, PopupMenuItem};
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::component::{ActiveTheme, Icon, Sizable, StyledExt, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, ClickEvent, Context, Div, Global, Hsla, InteractiveElement, IntoElement, MouseButton,
    ParentElement, SharedString, StatefulInteractiveElement, Styled, Task, WeakEntity, Window, div, px,
};

use crate::actions::{About, AddConnection};
use crate::app_state::{self, AppState};
use crate::browser::Location;
use crate::transfers_ui::start_job;
use crate::workspace::{Workspace, bottom_bar};
use crate::{connection_dialog, dialogs};

/// A narrow column of connection badges beside the chosen connection's buckets.
pub fn render(workspace: &mut Workspace, cx: &mut Context<Workspace>) -> impl IntoElement {
    let theme = cx.theme().clone();
    let active = workspace.active_location(cx);
    let connections = AppState::global(cx).read(cx).config.connections.clone();
    let wanted = workspace.sidebar_connection(cx);
    let current = wanted.and_then(|id| connections.iter().find(|c| c.id == id)).or(connections.first());
    let current_id = current.map(|c| c.id.clone());

    let mut badges = v_flex().items_center().gap_2().pt_2();
    for connection in &connections {
        let list = AppState::global(cx).read(cx).bucket_list(&connection.id);
        let failed = matches!(list, BucketList::Failed(_));
        if matches!(list, BucketList::NotListed) {
            let id = connection.id.clone();
            cx.defer(move |cx| AppState::global(cx).update(cx, |app, cx| app.ensure_buckets(&id, cx)));
        }
        let selected = current_id.as_deref() == Some(connection.id.as_str());
        let id = connection.id.clone();
        let entity = cx.entity().downgrade();
        let tooltip: SharedString = format!("{}\n{}", connection.name, connection.endpoint_label()).into();
        badges = badges.child(
            div()
                .id(SharedString::from(format!("rail-{}", connection.id)))
                .relative()
                .child(badge(connection, selected, &theme))
                .when(failed, |this| {
                    this.child(div().absolute().top(px(-2.)).right(px(-2.)).child(problem_dot(theme.danger)))
                })
                .tooltip(move |window, cx| Tooltip::new(tooltip.clone()).build(window, cx))
                .on_click(move |_, _, cx| {
                    let _ = entity.update(cx, |w, cx| w.pick_connection(id.clone(), cx));
                })
                .context_menu({
                    let connection = connection.clone();
                    let workspace = cx.entity().downgrade();
                    move |menu, _, _| connection_menu(menu, &connection, &workspace)
                }),
        );
    }
    badges = badges.child(
        Button::new("add-connection")
            .ghost()
            .small()
            .icon(IconName::Plus)
            .tooltip("Add a connection")
            .on_click(|_, window, cx| window.dispatch_action(Box::new(AddConnection), cx)),
    );

    let panel = current.map(|connection| {
        let app = AppState::global(cx).read(cx);
        let buckets = app.bucket_names(connection);
        // With no names to show, a row says so instead; see `bucket_rows`.
        let refreshing = !buckets.is_empty() && matches!(app.bucket_list(&connection.id), BucketList::Listing { .. });
        let connection_for_menu = connection.clone();
        let menu_workspace = cx.entity().downgrade();
        let (new_id, new_workspace) = (connection.id.clone(), cx.entity().downgrade());
        v_flex()
            .child(
                h_flex()
                    .py_2()
                    .pl_2()
                    .gap_2()
                    .child(
                        v_flex()
                            .flex_1()
                            .min_w_0()
                            .child(div().text_sm().font_semibold().truncate().child(connection.name.clone()))
                            .child(
                                div()
                                    .text_xs()
                                    .text_color(theme.muted_foreground)
                                    .truncate()
                                    .child(connection.endpoint_label()),
                            ),
                    )
                    .when(refreshing, |this| this.child(Spinner::new().xsmall().color(theme.muted_foreground)))
                    .child(
                        Button::new("new-bucket").ghost().xsmall().icon(IconName::Plus).tooltip("New bucket").on_click(
                            move |_, window, cx| prompt_new_bucket(new_id.clone(), new_workspace.clone(), window, cx),
                        ),
                    )
                    .child(
                        Button::new("connection-menu")
                            .ghost()
                            .xsmall()
                            .icon(IconName::Ellipsis)
                            .tooltip("Connection actions")
                            .dropdown_menu(move |menu, _, _| {
                                connection_menu(menu, &connection_for_menu, &menu_workspace)
                            }),
                    ),
            )
            .children(bucket_rows(connection, &buckets, active.as_ref(), cx))
    });

    h_flex()
        .h_full()
        .flex_shrink_0()
        .items_stretch()
        .bg(theme.sidebar)
        .border_r_1()
        .border_color(theme.border)
        .text_color(theme.sidebar_foreground)
        .child(
            v_flex()
                .w_12()
                .flex_shrink_0()
                .border_r_1()
                .border_color(theme.border)
                .child(div().id("rail").flex_1().min_h_0().overflow_y_scroll().child(badges))
                .child(bottom_bar(&theme).justify_center()),
        )
        .child(
            v_flex()
                .w_56()
                .child(div().id("connections").flex_1().min_h_0().overflow_y_scroll().px_2().pb_2().children(panel))
                .child(footer(cx)),
        )
}

// ----- Pieces -------------------------------------------------------------------------------

/// A rounded square with the connection's initials, tinted per connection.
fn badge(connection: &Connection, selected: bool, theme: &gpui_kit::component::Theme) -> Div {
    let color = badge_color(connection, theme);
    div()
        .size_8()
        .flex_shrink_0()
        .flex()
        .items_center()
        .justify_center()
        .rounded(px(8.))
        .text_xs()
        .font_bold()
        .bg(color.opacity(if selected { 0.9 } else { 0.25 }))
        .text_color(if selected { theme.background } else { theme.foreground })
        .when(selected, |this| this.border_2().border_color(theme.ring))
        .child(initials(&connection.name))
}

/// The small version of a connection's badge, for tabs.
pub fn tab_badge(connection: &Connection, theme: &gpui_kit::component::Theme) -> Div {
    div()
        .h_4()
        .px_1()
        .flex_shrink_0()
        .flex()
        .items_center()
        .rounded(px(4.))
        .text_size(px(9.))
        .font_bold()
        .bg(badge_color(connection, theme).opacity(0.3))
        .text_color(theme.foreground)
        .child(initials(&connection.name))
}

/// A colour that stays the same for a connection, from its id.
fn badge_color(connection: &Connection, theme: &gpui_kit::component::Theme) -> Hsla {
    let palette = [theme.blue, theme.green, theme.magenta, theme.yellow, theme.cyan];
    let hash = connection.id.bytes().fold(0usize, |h, b| h.wrapping_mul(31).wrapping_add(b as usize));
    palette[hash % palette.len()]
}

/// Two letters for a connection's name: the initials of its first two words, or the first two
/// letters when it is a single word.
fn initials(name: &str) -> String {
    let mut words = name.split_whitespace();
    let mut first = words.next().unwrap_or_default().chars();
    let second = words.next().and_then(|w| w.chars().next());
    first.next().into_iter().chain(second.or_else(|| first.next())).flat_map(char::to_uppercase).collect()
}

fn problem_dot(color: Hsla) -> Div {
    div().size_2().flex_shrink_0().rounded_full().bg(color)
}

fn connection_menu(menu: PopupMenu, connection: &Connection, workspace: &WeakEntity<Workspace>) -> PopupMenu {
    let (edit, remove) = (connection.clone(), connection.clone());
    let (refresh_id, pin_id, new_id) = (connection.id.clone(), connection.id.clone(), connection.id.clone());
    let workspace = workspace.clone();
    menu.item(
        PopupMenuItem::new("Edit…")
            .on_click(move |_, window, cx| connection_dialog::open(Some(edit.clone()), window, cx)),
    )
    .item(PopupMenuItem::new("Refresh bucket list").on_click(move |_, _, cx| {
        AppState::global(cx).update(cx, |app, cx| app.load_buckets(&refresh_id, cx));
    }))
    .item(
        PopupMenuItem::new("New bucket…")
            .on_click(move |_, window, cx| prompt_new_bucket(new_id.clone(), workspace.clone(), window, cx)),
    )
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
}

/// A connection's buckets, or what stands in for them while loading or after a failure.
fn bucket_rows(
    connection: &Connection,
    buckets: &[String],
    active: Option<&Location>,
    cx: &Context<Workspace>,
) -> Vec<AnyElement> {
    let theme = cx.theme().clone();
    let id = connection.id.clone();
    let mut rows = Vec::new();
    match AppState::global(cx).read(cx).bucket_list(&connection.id) {
        BucketList::Listing { .. } if buckets.is_empty() => rows.push(
            h_flex()
                .h_7()
                .px_2()
                .gap_2()
                .text_sm()
                .text_color(theme.muted_foreground)
                .child(Spinner::new().xsmall())
                .child("Loading buckets…")
                .into_any_element(),
        ),
        BucketList::Failed(error) => {
            let edit = connection.clone();
            let pin_id = id.clone();
            let denied = error.kind() == ErrorKind::AccessDenied;
            let message = match error.kind() {
                ErrorKind::AccessDenied => "This key can't list buckets. Add the ones you use by name.".to_owned(),
                ErrorKind::Network => format!("Can't reach {}.", connection.endpoint_label()),
                _ => error.message().to_owned(),
            };
            rows.push(
                v_flex()
                    .px_2()
                    .py_1()
                    .gap_1()
                    .child(div().text_xs().text_color(theme.muted_foreground).child(message))
                    .child(
                        h_flex()
                            .gap_1()
                            .when(error.kind() == ErrorKind::Credentials, |this| {
                                this.child(
                                    Button::new(SharedString::from(format!("keys-{id}")))
                                        .xsmall()
                                        .label("Enter keys…")
                                        .on_click(move |_, window, cx| {
                                            connection_dialog::open(Some(edit.clone()), window, cx)
                                        }),
                                )
                            })
                            .when(error.kind() == ErrorKind::Network, |this| {
                                let retry_id = id.clone();
                                this.child(
                                    Button::new(SharedString::from(format!("retry-{id}")))
                                        .xsmall()
                                        .label("Try again")
                                        .on_click(move |_, _, cx| {
                                            AppState::global(cx).update(cx, |app, cx| app.load_buckets(&retry_id, cx));
                                        }),
                                )
                            })
                            .when(denied, |this| {
                                this.child(
                                    Button::new(SharedString::from(format!("pin-{id}")))
                                        .xsmall()
                                        .label("Add bucket…")
                                        .on_click(move |_, window, cx| prompt_bucket(pin_id.clone(), window, cx)),
                                )
                            }),
                    )
                    .into_any_element(),
            );
        }
        BucketList::Listed(_) if buckets.is_empty() => {
            let (new_id, workspace) = (id.clone(), cx.entity().downgrade());
            rows.push(
                v_flex()
                    .px_2()
                    .py_1()
                    .gap_1()
                    .items_start()
                    .child(div().text_xs().text_color(theme.muted_foreground).child("No buckets yet."))
                    .child(Button::new("first-bucket").xsmall().label("New bucket…").on_click(move |_, window, cx| {
                        prompt_new_bucket(new_id.clone(), workspace.clone(), window, cx)
                    }))
                    .into_any_element(),
            )
        }
        _ => {}
    }
    for bucket in buckets {
        let is_active = active.is_some_and(|l| l.connection_id == connection.id && &l.bucket == bucket);
        let location = Location::root(connection.id.clone(), bucket.clone());
        let pinned = connection.pinned_buckets.contains(bucket);
        let (open_tab, menu_location, unpin_id, unpin_bucket) =
            (location.clone(), location.clone(), connection.id.clone(), bucket.clone());
        let workspace = cx.entity().downgrade();
        let menu_workspace = workspace.clone();
        rows.push(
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
                    let (delete_id, delete_bucket) = (unpin_id.clone(), unpin_bucket.clone());
                    menu.item(PopupMenuItem::new("Open in new tab").on_click(move |_, window, cx| {
                        let _ = workspace.update(cx, |w, cx| w.open_location(location.clone(), true, window, cx));
                    }))
                    .when(pinned, |menu| {
                        menu.item(PopupMenuItem::new("Remove from list").on_click(move |_, _, cx| {
                            AppState::global(cx).update(cx, |app, cx| app.unpin_bucket(&unpin_id, &unpin_bucket, cx));
                        }))
                    })
                    .separator()
                    .item(PopupMenuItem::new("Delete bucket…").danger().on_click(
                        move |_, window, cx| {
                            confirm_delete_bucket(delete_id.clone(), delete_bucket.clone(), window, cx)
                        },
                    ))
                })
                .into_any_element(),
        );
    }
    rows
}

fn footer(cx: &mut Context<Workspace>) -> impl IntoElement {
    let theme = cx.theme().clone();
    let theme_mode = AppState::global(cx).read(cx).config.settings.theme;
    bottom_bar(&theme)
        .px_2()
        .gap_1()
        .child(div().flex_1())
        .child(
            Button::new("about")
                .ghost()
                .xsmall()
                .icon(IconName::Info)
                .tooltip("About Bucky")
                .on_click(|_, window, cx| window.dispatch_action(Box::new(About), cx)),
        )
        .child(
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
                    for (mode, label) in
                        [(ThemeMode::System, "Match system"), (ThemeMode::Light, "Light"), (ThemeMode::Dark, "Dark")]
                    {
                        menu = menu.item(
                            PopupMenuItem::new(label)
                                .checked(mode == theme_mode)
                                .on_click(move |_, window, cx| crate::theme::set_mode(mode, window, cx)),
                        );
                    }
                    menu
                }),
        )
}

/// Ask for a name, create the bucket and open it. Creating takes a while: the
/// bucket only takes the front tab when that still shows what it did when the
/// user asked, and no dialog is open that may be about it.
fn prompt_new_bucket(connection_id: String, workspace: WeakEntity<Workspace>, window: &mut Window, cx: &mut App) {
    let taken = {
        let app = AppState::global(cx).read(cx);
        app.config.connection(&connection_id).map(|c| app.bucket_names(c).into_iter().collect()).unwrap_or_default()
    };
    dialogs::prompt_name(
        dialogs::NamePrompt {
            title: "New bucket".into(),
            label: "Bucket name".into(),
            initial: String::new(),
            select_stem: false,
            confirm: "Create".into(),
            rules: dialogs::NameRules::Bucket,
            taken,
        },
        move |name, window, cx| {
            let asked_at = workspace.upgrade().and_then(|w| w.read(cx).active_location(cx));
            let created =
                AppState::global(cx).update(cx, |app, cx| app.create_bucket(&connection_id, name.clone(), cx));
            let (id, workspace) = (connection_id.clone(), workspace.clone());
            window
                .spawn(cx, async move |cx| {
                    let result = created.await;
                    cx.update(|window, cx| match result {
                        Ok(()) => {
                            let location = Location::root(id, name);
                            let dialog_open = window.has_active_dialog(cx);
                            let focused = window.focused(cx).filter(|_| dialog_open);
                            let _ = workspace.update(cx, |w, cx| {
                                let new_tab = dialog_open || w.active_location(cx) != asked_at;
                                w.open_location(location, new_tab, window, cx);
                            });
                            // The new tab took the focus; an open dialog keeps it.
                            if let Some(focused) = focused {
                                window.focus(&focused, cx);
                            }
                        }
                        Err(error) => dialogs::notify_error(window, cx, &error),
                    })
                    .ok();
                })
                .detach();
        },
        window,
        cx,
    );
}

/// The latest check for objects before a bucket's deletion is confirmed, by
/// connection id and bucket.
#[derive(Default)]
struct DeletionChecks(HashMap<(String, String), Task<()>>);

impl Global for DeletionChecks {}

/// Ask before deleting a bucket; one with objects in it asks for its name.
/// Asking again while the bucket is being checked starts over, so that one
/// confirmation opens, also when the first check never gets an answer.
fn confirm_delete_bucket(connection_id: String, bucket: String, window: &mut Window, cx: &mut App) {
    let checked = (connection_id.clone(), bucket.clone());
    let check = {
        let bucket = bucket.clone();
        app_state::with_session(
            &connection_id,
            move |session| async move { session.in_time(session.has_objects(&bucket, "")).await },
            cx,
        )
    };
    let ask = window.spawn(cx, async move |cx| {
        let has_objects = check.await;
        cx.update(|window, cx| {
            let start = |deletion: BucketDeletion| {
                let (id, bucket) = (connection_id.clone(), bucket.clone());
                move |window: &mut Window, cx: &mut App| {
                    let bucket = bucket.clone();
                    start_job(&id, move |t, session| t.delete_bucket(session, bucket, deletion), window, cx);
                }
            };
            match has_objects {
                Ok(false) => dialogs::confirm_danger(
                    format!("Delete bucket “{bucket}”?"),
                    "The bucket is empty. Its name may be taken by someone else once it's gone.".to_owned(),
                    "Delete",
                    start(BucketDeletion::IfEmpty),
                    window,
                    cx,
                ),
                Ok(true) => dialogs::confirm_typed(
                    format!("Delete “{bucket}” and everything in it?"),
                    "Every object in the bucket is deleted, then the bucket. This can't be undone. \
                     Type the bucket's name to confirm."
                        .into(),
                    bucket.clone(),
                    "Delete bucket".into(),
                    start(BucketDeletion::WithObjects),
                    window,
                    cx,
                ),
                Err(error) => dialogs::notify_error(window, cx, &error),
            }
        })
        .ok();
    });
    // Drops an older check of this bucket, so that its answer opens nothing. Its
    // request still runs on until it ends.
    cx.default_global::<DeletionChecks>().0.insert(checked, ask);
}

fn prompt_bucket(connection_id: String, window: &mut Window, cx: &mut App) {
    dialogs::prompt_name(
        dialogs::NamePrompt {
            title: "Add bucket by name".into(),
            label: "Bucket name".into(),
            initial: String::new(),
            select_stem: false,
            confirm: "Add".into(),
            rules: dialogs::NameRules::Bucket,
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
    let id = connection.id;
    dialogs::confirm_danger(
        format!("Remove “{}”?", connection.name),
        "Bucky forgets this connection and its saved keys. Nothing in the buckets changes.".to_owned(),
        "Remove",
        move |_, cx| AppState::global(cx).update(cx, |app, cx| app.remove_connection(&id, cx)),
        window,
        cx,
    );
}

#[cfg(test)]
mod tests {
    use super::initials;

    #[test]
    fn initials_use_two_letters_of_a_single_word() {
        for (name, expected) in
            [("S3", "S3"), ("r2", "R2"), ("OS", "OS"), ("B2", "B2"), ("Backblaze", "BA"), ("x", "X")]
        {
            assert_eq!(initials(name), expected, "{name}");
        }
    }

    #[test]
    fn initials_use_the_first_two_words() {
        for (name, expected) in [("Cloudflare R2", "CR"), ("  my work bucket ", "MW"), ("", "")] {
            assert_eq!(initials(name), expected, "{name}");
        }
    }
}
