//! The Properties dialog: what an object or folder is, and for objects, the
//! headers, custom metadata, tags and permissions people can edit.

use bucky_core::acl::{self, Acl, Grant, Grantee, Owner, Permission};
use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::key_label;
use bucky_core::session::{self, ObjectInfo, ObjectMetadata};
use bucky_core::transfers::RemoteItem;
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::clipboard::Clipboard;
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::menu::{DropdownMenu, PopupMenuItem};
use gpui_kit::component::notification::Notification;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{ActiveTheme, Disableable, Sizable, StyledExt, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, AppContext, Context, Div, Entity, InteractiveElement, IntoElement, ParentElement, Render,
    SharedString, StatefulInteractiveElement, Styled, Task, Window, div, px,
};

use crate::app_state;

type Pairs = Vec<(String, String)>;

enum Details {
    Loading,
    Object(ObjectInfo),
    Folder { objects: u64, bytes: u64 },
    Failed(Error),
}

/// A part that loads separately: providers without it still get the rest.
enum Loaded<T> {
    Loading,
    Ready(T),
    Unsupported,
    Failed(String),
}

impl<T> Loaded<T> {
    fn ready(&self) -> Option<&T> {
        match self {
            Self::Ready(value) => Some(value),
            _ => None,
        }
    }
}

impl<T> From<Result<T, Error>> for Loaded<T> {
    fn from(result: Result<T, Error>) -> Self {
        match result {
            Ok(value) => Self::Ready(value),
            Err(e) if e.kind() == ErrorKind::Unsupported => Self::Unsupported,
            Err(e) => Self::Failed(e.message().to_owned()),
        }
    }
}

/// The kinds of grantee a grant row can be switched between.
#[derive(Clone, Copy, PartialEq, Eq)]
enum GranteeKind {
    Everyone,
    AuthenticatedUsers,
    Account,
    Email,
    Group,
}

impl GranteeKind {
    const ALL: [Self; 5] = [Self::Everyone, Self::AuthenticatedUsers, Self::Account, Self::Email, Self::Group];

    fn label(self) -> &'static str {
        match self {
            Self::Everyone => "Everyone",
            Self::AuthenticatedUsers => "Any signed-in user",
            Self::Account => "Account",
            Self::Email => "Email",
            Self::Group => "Group",
        }
    }

    /// What to type for this kind; `None` when the kind says it all.
    fn hint(self) -> Option<&'static str> {
        match self {
            Self::Everyone | Self::AuthenticatedUsers => None,
            Self::Account => Some("Canonical ID"),
            Self::Email => Some("Email address"),
            Self::Group => Some("Group URI"),
        }
    }
}

fn permission_label(permission: Permission) -> &'static str {
    match permission {
        Permission::Read => "Read",
        Permission::Write => "Write",
        Permission::ReadAcl => "Read permissions",
        Permission::WriteAcl => "Change permissions",
        Permission::FullControl => "Full control",
    }
}

/// One grant: who, by which name where the kind needs one, and what they may do.
struct GrantRow {
    kind: GranteeKind,
    value: Entity<InputState>,
    permission: Permission,
}

impl GrantRow {
    fn new(kind: GranteeKind, value: &str, permission: Permission, window: &mut Window, cx: &mut App) -> Self {
        let hint = kind.hint().unwrap_or_default();
        let value = cx.new(|cx| InputState::new(window, cx).default_value(value.to_owned()).placeholder(hint));
        Self { kind, value, permission }
    }

    fn of(grant: &Grant, window: &mut Window, cx: &mut App) -> Self {
        let (kind, value) = match &grant.grantee {
            Grantee::Everyone => (GranteeKind::Everyone, ""),
            Grantee::AuthenticatedUsers => (GranteeKind::AuthenticatedUsers, ""),
            Grantee::Account(id) => (GranteeKind::Account, id.as_str()),
            Grantee::Email(email) => (GranteeKind::Email, email.as_str()),
            Grantee::Group(uri) => (GranteeKind::Group, uri.as_str()),
        };
        Self::new(kind, value, grant.permission, window, cx)
    }

    fn read(&self, cx: &App) -> Grant {
        let value = self.value.read(cx).value().trim().to_owned();
        let grantee = match self.kind {
            GranteeKind::Everyone => Grantee::Everyone,
            GranteeKind::AuthenticatedUsers => Grantee::AuthenticatedUsers,
            GranteeKind::Account => Grantee::Account(value),
            GranteeKind::Email => Grantee::Email(value),
            GranteeKind::Group => Grantee::Group(value),
        };
        Grant { grantee, permission: self.permission }
    }
}

/// A name and value input on one row.
struct Pair {
    name: Entity<InputState>,
    value: Entity<InputState>,
}

impl Pair {
    fn new(name: &str, value: &str, name_hint: &str, window: &mut Window, cx: &mut App) -> Self {
        Self {
            name: cx
                .new(|cx| InputState::new(window, cx).default_value(name.to_owned()).placeholder(name_hint.to_owned())),
            value: cx.new(|cx| InputState::new(window, cx).default_value(value.to_owned()).placeholder("Value")),
        }
    }

    fn read(&self, cx: &App) -> (String, String) {
        (self.name.read(cx).value().trim().to_owned(), self.value.read(cx).value().trim().to_owned())
    }
}

/// One standard header: its label, an example value, and its field.
struct Header {
    label: &'static str,
    hint: &'static str,
    field: fn(&mut ObjectMetadata) -> &mut Option<String>,
}

/// The standard headers, in display order.
const HEADERS: [Header; 5] = [
    Header { label: "Content type", hint: "application/octet-stream", field: |m| &mut m.content_type },
    Header { label: "Cache control", hint: "max-age=3600", field: |m| &mut m.cache_control },
    Header {
        label: "Content disposition", hint: "attachment; filename=\"…\"", field: |m| &mut m.content_disposition
    },
    Header { label: "Content encoding", hint: "gzip", field: |m| &mut m.content_encoding },
    Header { label: "Content language", hint: "en", field: |m| &mut m.content_language },
];

pub struct PropertiesView {
    connection_id: String,
    bucket: String,
    item: RemoteItem,
    details: Details,
    tags: Loaded<Pairs>,
    acl: Loaded<Acl>,
    headers: Vec<Entity<InputState>>,
    custom: Vec<Pair>,
    tag_rows: Vec<Pair>,
    grant_rows: Vec<GrantRow>,
    saving: bool,
    error: Option<SharedString>,
    on_saved: Box<dyn Fn(&mut App)>,
    _task: Task<()>,
}

impl PropertiesView {
    fn loaded(&mut self, info: ObjectInfo, window: &mut Window, cx: &mut Context<Self>) {
        let mut current = info.metadata.clone();
        self.headers = HEADERS
            .iter()
            .map(|header| {
                let value = (header.field)(&mut current).clone().unwrap_or_default();
                cx.new(|cx| InputState::new(window, cx).default_value(value).placeholder(header.hint))
            })
            .collect();
        self.custom = info.metadata.custom.iter().map(|(n, v)| Pair::new(n, v, "Name", window, cx)).collect();
        self.details = Details::Object(info);
    }

    fn tags_loaded(&mut self, tags: Loaded<Pairs>, window: &mut Window, cx: &mut Context<Self>) {
        if let Loaded::Ready(pairs) = &tags {
            self.tag_rows = pairs.iter().map(|(n, v)| Pair::new(n, v, "Name", window, cx)).collect();
        }
        self.tags = tags;
    }

    fn acl_loaded(&mut self, acl: Loaded<Acl>, window: &mut Window, cx: &mut Context<Self>) {
        if let Loaded::Ready(acl) = &acl {
            self.grant_rows = acl.grants.iter().map(|grant| GrantRow::of(grant, window, cx)).collect();
        }
        self.acl = acl;
    }

    /// The form's values; name and value rows left entirely empty are ignored.
    fn form(&self, cx: &App) -> (ObjectMetadata, Pairs, Vec<Grant>) {
        let mut metadata = ObjectMetadata::default();
        for (header, input) in HEADERS.iter().zip(&self.headers) {
            let value = input.read(cx).value().trim().to_owned();
            *(header.field)(&mut metadata) = (!value.is_empty()).then_some(value);
        }
        let pairs = |rows: &[Pair]| -> Pairs {
            let mut out: Pairs =
                rows.iter().map(|p| p.read(cx)).filter(|(n, v)| !(n.is_empty() && v.is_empty())).collect();
            out.sort();
            out
        };
        metadata.custom = pairs(&self.custom);
        (metadata, pairs(&self.tag_rows), self.grant_rows.iter().map(|row| row.read(cx)).collect())
    }

    fn save(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.saving {
            return;
        }
        let Details::Object(info) = &self.details else { return };
        let (metadata, tags, grants) = self.form(cx);
        let old_tags = self.tags.ready();
        let old_acl = self.acl.ready();
        let check = session::validate_custom_metadata(&metadata.custom)
            .and_then(|()| if old_tags.is_some() { session::validate_tags(&tags) } else { Ok(()) })
            .and_then(|()| if old_acl.is_some() { acl::validate_grants(&grants) } else { Ok(()) });
        if let Err(problem) = check {
            self.error = Some(problem.into());
            cx.notify();
            return;
        }
        let metadata_changed = metadata != info.metadata;
        let tags_changed = old_tags.is_some_and(|old| *old != tags);
        let acl_changed = old_acl.is_some_and(|old| old.grants != grants);
        if !metadata_changed && !tags_changed && !acl_changed {
            window.close_dialog(cx);
            return;
        }
        let acl = old_acl.filter(|_| acl_changed).map(|old| Acl { owner: old.owner.clone(), grants });
        self.saving = true;
        self.error = None;
        cx.notify();
        let (bucket, key, size) = (self.bucket.clone(), self.item.key.clone(), info.size);
        let work = app_state::with_session(
            &self.connection_id,
            move |session| async move {
                if metadata_changed {
                    session.set_metadata(&bucket, &key, size, &metadata).await?;
                }
                if tags_changed {
                    session.set_tags(&bucket, &key, &tags).await?;
                }
                if let Some(acl) = acl {
                    session.set_acl(&bucket, &key, &acl).await?;
                }
                Ok(())
            },
            cx,
        );
        self._task = cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, window, cx| match result {
                Ok(()) => {
                    (this.on_saved)(cx);
                    window.close_dialog(cx);
                    window.push_notification(Notification::success("Properties saved").autohide(true), cx);
                }
                Err(error) => {
                    this.saving = false;
                    this.error = Some(error.message().to_owned().into());
                    cx.notify();
                }
            });
        });
    }

    fn row(label: &'static str, value: impl Into<SharedString>, cx: &App) -> Div {
        h_flex()
            .items_start()
            .gap_4()
            .py_1()
            .child(div().w_40().flex_shrink_0().text_sm().text_color(cx.theme().muted_foreground).child(label))
            .child(div().flex_1().min_w_0().text_sm().child(value.into()))
    }

    /// A row whose value is worth pasting elsewhere. The value wraps in the
    /// space the button leaves, so a long one never pushes the button out.
    fn copyable_row(label: &'static str, value: impl Into<SharedString>, tooltip: &'static str, cx: &App) -> Div {
        let value = value.into();
        Self::row(label, value.clone(), cx)
            .child(div().flex_shrink_0().child(Clipboard::new(label).value(value).tooltip(tooltip)))
    }

    /// What stands in for a part that is not there to edit.
    fn unavailable<T>(part: &Loaded<T>, what: &str, cx: &App) -> Option<AnyElement> {
        let muted = cx.theme().muted_foreground;
        let text = match part {
            Loaded::Ready(_) => return None,
            Loaded::Loading => {
                let loading = h_flex().gap_2().text_sm().text_color(muted).child(Spinner::new().xsmall());
                return Some(loading.child(format!("Loading {what}…")).into_any_element());
            }
            Loaded::Unsupported => format!("This provider doesn't support {what}."),
            Loaded::Failed(message) => format!("Couldn't load {what}: {message}"),
        };
        Some(div().py_1().text_sm().text_color(muted).child(text).into_any_element())
    }

    fn heading(text: &'static str, cx: &App) -> impl IntoElement {
        div().pt_4().pb_1().text_xs().font_semibold().text_color(cx.theme().muted_foreground).child(text)
    }

    fn pair_rows(&self, tags: bool, cx: &mut Context<Self>) -> AnyElement {
        let rows = if tags { &self.tag_rows } else { &self.custom };
        let id = if tags { "tag" } else { "meta" };
        let mut list = v_flex().gap_1p5();
        for (ix, pair) in rows.iter().enumerate() {
            list = list.child(
                h_flex()
                    .gap_1p5()
                    .child(div().w_40().child(Input::new(&pair.name).small().disabled(self.saving)))
                    .child(div().flex_1().child(Input::new(&pair.value).small().disabled(self.saving)))
                    .child(
                        Button::new((SharedString::from(format!("{id}-remove")), ix))
                            .ghost()
                            .xsmall()
                            .icon(IconName::X)
                            .tooltip("Remove")
                            .disabled(self.saving)
                            .on_click(cx.listener(move |this, _, _, cx| {
                                let rows = if tags { &mut this.tag_rows } else { &mut this.custom };
                                if ix < rows.len() {
                                    rows.remove(ix);
                                }
                                cx.notify();
                            })),
                    ),
            );
        }
        let full = tags && rows.len() >= session::MAX_TAGS;
        list.child(
            h_flex().child(
                Button::new(SharedString::from(format!("{id}-add")))
                    .ghost()
                    .xsmall()
                    .icon(IconName::Plus)
                    .label(if tags { "Add tag" } else { "Add metadata" })
                    .disabled(self.saving || full)
                    .on_click(cx.listener(move |this, _, window, cx| {
                        let pair = Pair::new("", "", "Name", window, cx);
                        pair.name.update(cx, |state, cx| state.focus(window, cx));
                        if tags {
                            this.tag_rows.push(pair)
                        } else {
                            this.custom.push(pair)
                        }
                        cx.notify();
                    })),
            ),
        )
        .into_any_element()
    }

    fn grant_rows(&self, owner: Option<&Owner>, cx: &mut Context<Self>) -> AnyElement {
        let this = cx.entity().downgrade();
        let mut list = v_flex().gap_1p5();
        if let Some(owner) = owner {
            list = list.child(Self::row("Owner", owner.name.clone().unwrap_or_else(|| owner.id.clone()), cx));
        }
        for (ix, row) in self.grant_rows.iter().enumerate() {
            let (kind, permission) = (row.kind, row.permission);
            let kind_button = Button::new(("grant-kind", ix))
                .small()
                .label(kind.label())
                .dropdown_caret(true)
                .w_full()
                .disabled(self.saving)
                .dropdown_menu({
                    let this = this.clone();
                    move |mut menu, _, _| {
                        for choice in GranteeKind::ALL {
                            let this = this.clone();
                            menu = menu.item(PopupMenuItem::new(choice.label()).checked(choice == kind).on_click(
                                move |_, window, cx| {
                                    let _ = this.update(cx, |view, cx| {
                                        if let Some(row) = view.grant_rows.get_mut(ix).filter(|row| row.kind != choice)
                                        {
                                            *row = GrantRow::new(choice, "", row.permission, window, cx);
                                            cx.notify();
                                        }
                                    });
                                },
                            ));
                        }
                        menu
                    }
                });
            let permission_button = Button::new(("grant-permission", ix))
                .small()
                .label(permission_label(permission))
                .dropdown_caret(true)
                .w_full()
                .disabled(self.saving)
                .dropdown_menu({
                    let this = this.clone();
                    move |mut menu, _, _| {
                        for choice in Permission::OBJECT {
                            let this = this.clone();
                            menu = menu.item(
                                PopupMenuItem::new(permission_label(choice)).checked(choice == permission).on_click(
                                    move |_, _, cx| {
                                        let _ = this.update(cx, |view, cx| {
                                            if let Some(row) = view.grant_rows.get_mut(ix) {
                                                row.permission = choice;
                                                cx.notify();
                                            }
                                        });
                                    },
                                ),
                            );
                        }
                        menu
                    }
                });
            list = list.child(
                h_flex()
                    .gap_1p5()
                    .child(div().w_40().child(kind_button))
                    .child(div().flex_1().min_w_0().when(kind.hint().is_some(), |this| {
                        this.child(Input::new(&row.value).small().disabled(self.saving))
                    }))
                    .child(div().w_40().child(permission_button))
                    .child(
                        Button::new(("grant-remove", ix))
                            .ghost()
                            .xsmall()
                            .icon(IconName::X)
                            .tooltip("Remove")
                            .disabled(self.saving)
                            .on_click(cx.listener(move |this, _, _, cx| {
                                if ix < this.grant_rows.len() {
                                    this.grant_rows.remove(ix);
                                }
                                cx.notify();
                            })),
                    ),
            );
        }
        list.child(
            h_flex().child(
                Button::new("grant-add")
                    .ghost()
                    .xsmall()
                    .icon(IconName::Plus)
                    .label("Add grant")
                    .disabled(self.saving || self.grant_rows.len() >= acl::MAX_GRANTS)
                    .on_click(cx.listener(|this, _, window, cx| {
                        this.grant_rows.push(GrantRow::new(GranteeKind::Everyone, "", Permission::Read, window, cx));
                        cx.notify();
                    })),
            ),
        )
        .into_any_element()
    }
}

impl Render for PropertiesView {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        let uri = format!("s3://{}/{}", self.bucket, self.item.key);
        let mut body = v_flex()
            .child(Self::row("Name", key_label(&self.item.key).to_owned(), cx))
            .child(Self::copyable_row("Location", uri, "Copy location", cx));
        let exact = |bytes: u64| format!("{} ({} bytes)", format::size(bytes), format::count(bytes));
        match &self.details {
            Details::Loading => {
                body = body.child(
                    h_flex()
                        .gap_2()
                        .py_2()
                        .text_sm()
                        .text_color(theme.muted_foreground)
                        .child(Spinner::new().small())
                        .child(if self.item.is_folder() { "Counting objects…" } else { "Loading…" }),
                );
            }
            Details::Failed(error) => {
                body = body.child(div().py_2().text_sm().text_color(theme.danger).child(error.message().to_owned()));
            }
            Details::Folder { objects, bytes } => {
                body = body
                    .child(Self::row("Contains", format::plural(*objects, "object", "objects"), cx))
                    .child(Self::row("Total size", exact(*bytes), cx));
            }
            Details::Object(info) => {
                body = body.child(Self::row("Size", exact(info.size), cx));
                if let Some(modified) = info.modified {
                    body = body.child(Self::row("Modified", format::datetime(modified), cx));
                }
                if let Some(class) = &info.storage_class {
                    body = body.child(Self::row("Storage class", class.clone(), cx));
                }
                if let Some(etag) = &info.etag {
                    body = body.child(Self::copyable_row("ETag", etag.clone(), "Copy ETag", cx));
                }
                body = body.child(Self::heading("HEADERS", cx));
                for (header, input) in HEADERS.iter().zip(&self.headers) {
                    body = body.child(
                        h_flex()
                            .gap_4()
                            .py_0p5()
                            .child(
                                div()
                                    .w_40()
                                    .flex_shrink_0()
                                    .text_sm()
                                    .text_color(theme.muted_foreground)
                                    .child(header.label),
                            )
                            .child(div().flex_1().child(Input::new(input).small().disabled(self.saving))),
                    );
                }
                body = body.child(Self::heading("CUSTOM METADATA", cx)).child(self.pair_rows(false, cx));
                body = body.child(Self::heading("TAGS", cx));
                body =
                    body.child(Self::unavailable(&self.tags, "tags", cx).unwrap_or_else(|| self.pair_rows(true, cx)));
                body = body.child(Self::heading("PERMISSIONS", cx));
                let owner = self.acl.ready().and_then(|acl| acl.owner.as_ref());
                body = body.child(
                    Self::unavailable(&self.acl, "object permissions", cx)
                        .unwrap_or_else(|| self.grant_rows(owner, cx)),
                );
            }
        }
        v_flex()
            .gap_2()
            .child(div().id("properties-body").max_h(px(520.)).overflow_y_scroll().pr_2().child(body))
            .when_some(self.error.clone(), |this, error| {
                this.child(div().text_sm().text_color(theme.danger).child(error))
            })
    }
}

/// Show an object's or folder's properties. `on_saved` runs after edits are
/// saved, to refresh views of the folder.
pub fn show(
    connection_id: String,
    bucket: String,
    item: RemoteItem,
    on_saved: impl Fn(&mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let is_folder = item.is_folder();
    let found = {
        let (bucket, key) = (bucket.clone(), item.key.clone());
        app_state::with_session(
            &connection_id,
            move |session| async move {
                if is_folder {
                    let usage = session.usage(&bucket, &key).await;
                    return Ok((usage.map(|(objects, bytes)| Details::Folder { objects, bytes }), None));
                }
                let (head, tags, acl) = futures::join!(
                    session.head(&bucket, &key),
                    session.tags(&bucket, &key),
                    session.acl(&bucket, &key)
                );
                Ok((head.map(Details::Object), Some((Loaded::from(tags), Loaded::from(acl)))))
            },
            cx,
        )
    };
    let view = cx.new(|cx| {
        let task = cx.spawn_in(window, async move |this, cx| {
            let (details, parts) = found.await.unwrap_or_else(|error| (Err(error), None));
            let _ = this.update_in(cx, |this: &mut PropertiesView, window, cx| {
                match details {
                    Ok(Details::Object(info)) => this.loaded(info, window, cx),
                    Ok(details) => this.details = details,
                    Err(error) => this.details = Details::Failed(error),
                }
                if let Some((tags, acl)) = parts {
                    this.tags_loaded(tags, window, cx);
                    this.acl_loaded(acl, window, cx);
                }
                cx.notify();
            });
        });
        PropertiesView {
            connection_id,
            bucket,
            item,
            details: Details::Loading,
            tags: Loaded::Loading,
            acl: Loaded::Loading,
            headers: Vec::new(),
            custom: Vec::new(),
            tag_rows: Vec::new(),
            grant_rows: Vec::new(),
            saving: false,
            error: None,
            on_saved: Box::new(on_saved),
            _task: task,
        }
    });
    window.open_dialog(cx, move |dialog, _, cx| {
        let state = view.read(cx);
        let saving = state.saving;
        let editable = matches!(state.details, Details::Object(_)) && !saving;
        let save_view = view.clone();
        let footer = if is_folder {
            h_flex()
                .justify_end()
                .child(Button::new("close").label("Close").on_click(|_, window, cx| window.close_dialog(cx)))
        } else {
            h_flex()
                .justify_end()
                .gap_2()
                .child(Button::new("cancel").label("Cancel").on_click(|_, window, cx| window.close_dialog(cx)))
                .child(
                    Button::new("save")
                        .primary()
                        .label(if saving { "Saving…" } else { "Save" })
                        .loading(saving)
                        .disabled(!editable)
                        .on_click(move |_, window, cx| save_view.update(cx, |view, cx| view.save(window, cx))),
                )
        };
        let enter_view = view.clone();
        dialog
            .title("Properties")
            .w(px(600.))
            // Enter saves an object's edits; a folder's dialog just closes.
            .on_ok(move |_, window, cx| {
                if is_folder {
                    return true;
                }
                enter_view.update(cx, |view, cx| view.save(window, cx));
                false
            })
            .child(view.clone())
            .footer(footer)
    });
}
