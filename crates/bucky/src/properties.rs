//! The Properties dialog: what an object or folder is, and for objects, the
//! headers, custom metadata, tags and permissions people can edit.

use std::rc::Rc;

use bucky_core::acl::{self, Acl, Grant, Grantee, Owner, Permission};
use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::key_label;
use bucky_core::session::{self, ObjectInfo, ObjectMetadata};
use bucky_core::transfers::RemoteItem;
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::clipboard::Clipboard;
use gpui_kit::component::dialog::DialogId;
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

enum State {
    Loading { _task: Task<()> },
    Failed(Error),
    Folder { objects: u64, bytes: u64 },
    Object(Box<ObjectForm>),
}

/// A part that not every provider has, or lets everyone read: the rest of the
/// object can be edited without it.
enum Part<T, Row> {
    Ready { saved: T, rows: Vec<Row> },
    Unsupported,
    Failed(String),
}

impl<T, Row> Part<T, Row> {
    fn new(loaded: Result<T, Error>, rows: impl FnOnce(&T) -> Vec<Row>) -> Self {
        match loaded {
            Ok(saved) => Self::Ready { rows: rows(&saved), saved },
            Err(e) if e.kind() == ErrorKind::Unsupported => Self::Unsupported,
            Err(e) => Self::Failed(e.message().to_owned()),
        }
    }

    fn rows(&self) -> &[Row] {
        match self {
            Self::Ready { rows, .. } => rows,
            Self::Unsupported | Self::Failed(_) => &[],
        }
    }

    fn rows_mut(&mut self) -> Option<&mut Vec<Row>> {
        match self {
            Self::Ready { rows, .. } => Some(rows),
            Self::Unsupported | Self::Failed(_) => None,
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

/// One request a save makes, with the value it stores.
#[derive(Debug, PartialEq)]
enum Change {
    Metadata(ObjectMetadata),
    Tags(Pairs),
    Acl(Acl),
}

enum Phase {
    Editing { problem: Option<SharedString> },
    Saving,
}

/// A loaded object: each part as the provider has it, next to its inputs.
struct ObjectForm {
    info: ObjectInfo,
    headers: Vec<Entity<InputState>>,
    custom: Vec<Pair>,
    tags: Part<Pairs, Pair>,
    acl: Part<Acl, GrantRow>,
    phase: Phase,
}

impl ObjectForm {
    fn new(
        info: ObjectInfo,
        tags: Result<Pairs, Error>,
        acl: Result<Acl, Error>,
        window: &mut Window,
        cx: &mut App,
    ) -> Self {
        let mut current = info.metadata.clone();
        let headers = HEADERS
            .iter()
            .map(|header| {
                let value = (header.field)(&mut current).clone().unwrap_or_default();
                cx.new(|cx| InputState::new(window, cx).default_value(value).placeholder(header.hint))
            })
            .collect();
        let mut pairs =
            |pairs: &Pairs| pairs.iter().map(|(n, v)| Pair::new(n, v, "Name", window, cx)).collect::<Vec<_>>();
        let custom = pairs(&info.metadata.custom);
        let tags = Part::new(tags, pairs);
        let acl = Part::new(acl, |acl| acl.grants.iter().map(|grant| GrantRow::of(grant, window, cx)).collect());
        Self { info, headers, custom, tags, acl, phase: Phase::Editing { problem: None } }
    }

    fn saving(&self) -> bool {
        matches!(self.phase, Phase::Saving)
    }

    fn pairs_mut(&mut self, tags: bool) -> Option<&mut Vec<Pair>> {
        if tags { self.tags.rows_mut() } else { Some(&mut self.custom) }
    }

    /// What the inputs hold; name and value rows left entirely empty are
    /// ignored, and a part that is not there to edit reads as empty.
    fn values(&self, cx: &App) -> (ObjectMetadata, Pairs, Vec<Grant>) {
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
        (metadata, pairs(self.tags.rows()), self.acl.rows().iter().map(|row| row.read(cx)).collect())
    }

    /// What a save has to send for the provider to have these values, or what
    /// is wrong with them. Metadata goes first: storing it copies the object.
    fn changes(&self, metadata: ObjectMetadata, tags: Pairs, grants: Vec<Grant>) -> Result<Vec<Change>, String> {
        let mut changes = Vec::new();
        session::validate_custom_metadata(&metadata.custom)?;
        if metadata != self.info.metadata {
            changes.push(Change::Metadata(metadata));
        }
        if let Part::Ready { saved, .. } = &self.tags {
            session::validate_tags(&tags)?;
            if *saved != tags {
                changes.push(Change::Tags(tags));
            }
        }
        if let Part::Ready { saved, .. } = &self.acl {
            acl::validate_grants(&grants)?;
            if saved.grants != grants {
                changes.push(Change::Acl(Acl { owner: saved.owner.clone(), grants }));
            }
        }
        Ok(changes)
    }

    /// The provider has this change now, so later edits compare with it.
    fn stored(&mut self, change: Change) {
        match change {
            Change::Metadata(metadata) => self.info.metadata = metadata,
            Change::Tags(tags) => {
                if let Part::Ready { saved, .. } = &mut self.tags {
                    *saved = tags;
                }
            }
            Change::Acl(acl) => {
                if let Part::Ready { saved, .. } = &mut self.acl {
                    *saved = acl;
                }
            }
        }
    }
}

pub struct PropertiesView {
    connection_id: String,
    bucket: String,
    item: RemoteItem,
    state: State,
    /// The dialog showing this view, known once it is open.
    dialog: Option<DialogId>,
    on_saved: Rc<dyn Fn(&mut App)>,
}

impl PropertiesView {
    /// The object's form while its inputs can be changed.
    fn editing(&mut self) -> Option<&mut ObjectForm> {
        match &mut self.state {
            State::Object(form) if !form.saving() => Some(form),
            _ => None,
        }
    }

    fn grant_mut(&mut self, ix: usize) -> Option<&mut GrantRow> {
        self.editing()?.acl.rows_mut()?.get_mut(ix)
    }

    /// Close this dialog, and not one that opened over it since.
    fn close(&self, window: &mut Window, cx: &mut App) {
        if let Some(dialog) = self.dialog {
            window.close_dialog_by_id(dialog, cx);
        }
    }

    fn save(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(form) = self.editing() else { return };
        let (metadata, tags, grants) = form.values(cx);
        let changes = match form.changes(metadata, tags, grants) {
            Ok(changes) => changes,
            Err(problem) => {
                form.phase = Phase::Editing { problem: Some(problem.into()) };
                cx.notify();
                return;
            }
        };
        if changes.is_empty() {
            self.close(window, cx);
            return;
        }
        form.phase = Phase::Saving;
        cx.notify();
        let size = form.info.size;
        let (bucket, key) = (self.bucket.clone(), self.item.key.clone());
        let work = app_state::with_session(
            &self.connection_id,
            move |session| async move {
                let mut stored = Vec::new();
                for change in changes {
                    let sent = match &change {
                        Change::Metadata(metadata) => session.set_metadata(&bucket, &key, size, metadata).await,
                        Change::Tags(tags) => session.set_tags(&bucket, &key, tags).await,
                        Change::Acl(acl) => session.set_acl(&bucket, &key, acl).await,
                    };
                    if let Err(error) = sent {
                        return Ok((stored, Some(error)));
                    }
                    stored.push(change);
                }
                Ok((stored, None))
            },
            cx,
        );
        let on_saved = self.on_saved.clone();
        // Not held by the view: closing the dialog doesn't stop the requests,
        // and what they change still has to show in the folder.
        cx.spawn_in(window, async move |this, cx| {
            let (stored, error) = work.await.unwrap_or_else(|error| (Vec::new(), Some(error)));
            if !stored.is_empty() {
                let _ = cx.update(|_, cx| on_saved(cx));
            }
            let _ = this.update_in(cx, |this, window, cx| this.save_ended(stored, error, window, cx));
        })
        .detach();
    }

    fn save_ended(&mut self, stored: Vec<Change>, error: Option<Error>, window: &mut Window, cx: &mut Context<Self>) {
        let State::Object(form) = &mut self.state else { return };
        if let Some(error) = error {
            for change in stored {
                form.stored(change);
            }
            form.phase = Phase::Editing { problem: Some(error.message().to_owned().into()) };
            cx.notify();
        } else {
            // The form stays in `Saving` while the dialog closes, so another Enter sends nothing.
            self.close(window, cx);
            window.push_notification(Notification::success("Properties saved").autohide(true), cx);
        }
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
    fn unavailable<T, Row>(part: &Part<T, Row>, what: &str, cx: &App) -> Option<AnyElement> {
        let text = match part {
            Part::Ready { .. } => return None,
            Part::Unsupported => format!("This provider doesn't support {what}."),
            Part::Failed(message) => format!("Couldn't load {what}: {message}"),
        };
        Some(div().py_1().text_sm().text_color(cx.theme().muted_foreground).child(text).into_any_element())
    }

    fn heading(text: &'static str, cx: &App) -> impl IntoElement {
        div().pt_4().pb_1().text_xs().font_semibold().text_color(cx.theme().muted_foreground).child(text)
    }

    fn pair_rows(rows: &[Pair], tags: bool, saving: bool, cx: &mut Context<Self>) -> AnyElement {
        let id = if tags { "tag" } else { "meta" };
        let mut list = v_flex().gap_1p5();
        for (ix, pair) in rows.iter().enumerate() {
            list = list.child(
                h_flex()
                    .gap_1p5()
                    .child(div().w_40().child(Input::new(&pair.name).small().disabled(saving)))
                    .child(div().flex_1().child(Input::new(&pair.value).small().disabled(saving)))
                    .child(
                        Button::new((SharedString::from(format!("{id}-remove")), ix))
                            .ghost()
                            .xsmall()
                            .icon(IconName::X)
                            .tooltip("Remove")
                            .disabled(saving)
                            .on_click(cx.listener(move |this, _, _, cx| {
                                if let Some(rows) = this.editing().and_then(|form| form.pairs_mut(tags))
                                    && ix < rows.len()
                                {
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
                    .disabled(saving || full)
                    .on_click(cx.listener(move |this, _, window, cx| {
                        if let Some(rows) = this.editing().and_then(|form| form.pairs_mut(tags)) {
                            let pair = Pair::new("", "", "Name", window, cx);
                            pair.name.update(cx, |state, cx| state.focus(window, cx));
                            rows.push(pair);
                        }
                        cx.notify();
                    })),
            ),
        )
        .into_any_element()
    }

    fn grant_rows(rows: &[GrantRow], owner: Option<&Owner>, saving: bool, cx: &mut Context<Self>) -> AnyElement {
        let this = cx.entity().downgrade();
        let mut list = v_flex().gap_1p5();
        if let Some(owner) = owner {
            list = list.child(Self::row("Owner", owner.name.clone().unwrap_or_else(|| owner.id.clone()), cx));
        }
        for (ix, row) in rows.iter().enumerate() {
            let (kind, permission) = (row.kind, row.permission);
            let kind_button = Button::new(("grant-kind", ix))
                .small()
                .label(kind.label())
                .dropdown_caret(true)
                .w_full()
                .disabled(saving)
                .dropdown_menu({
                    let this = this.clone();
                    move |mut menu, _, _| {
                        for choice in GranteeKind::ALL {
                            let this = this.clone();
                            menu = menu.item(PopupMenuItem::new(choice.label()).checked(choice == kind).on_click(
                                move |_, window, cx| {
                                    let _ = this.update(cx, |view, cx| {
                                        if let Some(row) = view.grant_mut(ix).filter(|row| row.kind != choice) {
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
                .disabled(saving)
                .dropdown_menu({
                    let this = this.clone();
                    move |mut menu, _, _| {
                        for choice in Permission::OBJECT {
                            let this = this.clone();
                            menu = menu.item(
                                PopupMenuItem::new(permission_label(choice)).checked(choice == permission).on_click(
                                    move |_, _, cx| {
                                        let _ = this.update(cx, |view, cx| {
                                            if let Some(row) = view.grant_mut(ix) {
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
                        this.child(Input::new(&row.value).small().disabled(saving))
                    }))
                    .child(div().w_40().child(permission_button))
                    .child(
                        Button::new(("grant-remove", ix))
                            .ghost()
                            .xsmall()
                            .icon(IconName::X)
                            .tooltip("Remove")
                            .disabled(saving)
                            .on_click(cx.listener(move |this, _, _, cx| {
                                if let Some(rows) = this.editing().and_then(|form| form.acl.rows_mut())
                                    && ix < rows.len()
                                {
                                    rows.remove(ix);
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
                    .disabled(saving || rows.len() >= acl::MAX_GRANTS)
                    .on_click(cx.listener(|this, _, window, cx| {
                        if let Some(rows) = this.editing().and_then(|form| form.acl.rows_mut()) {
                            rows.push(GrantRow::new(GranteeKind::Everyone, "", Permission::Read, window, cx));
                        }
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
        let mut problem = None;
        match &self.state {
            State::Loading { .. } => {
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
            State::Failed(error) => {
                body = body.child(div().py_2().text_sm().text_color(theme.danger).child(error.message().to_owned()));
            }
            State::Folder { objects, bytes } => {
                body = body
                    .child(Self::row("Contains", format::plural(*objects, "object", "objects"), cx))
                    .child(Self::row("Total size", exact(*bytes), cx));
            }
            State::Object(form) => {
                let (info, saving) = (&form.info, form.saving());
                if let Phase::Editing { problem: found } = &form.phase {
                    problem = found.clone();
                }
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
                for (header, input) in HEADERS.iter().zip(&form.headers) {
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
                            .child(div().flex_1().child(Input::new(input).small().disabled(saving))),
                    );
                }
                body = body.child(Self::heading("CUSTOM METADATA", cx));
                body = body.child(Self::pair_rows(&form.custom, false, saving, cx));
                body = body.child(Self::heading("TAGS", cx));
                body = body.child(
                    Self::unavailable(&form.tags, "tags", cx)
                        .unwrap_or_else(|| Self::pair_rows(form.tags.rows(), true, saving, cx)),
                );
                body = body.child(Self::heading("PERMISSIONS", cx));
                let owner = match &form.acl {
                    Part::Ready { saved, .. } => saved.owner.as_ref(),
                    Part::Unsupported | Part::Failed(_) => None,
                };
                body = body.child(
                    Self::unavailable(&form.acl, "object permissions", cx)
                        .unwrap_or_else(|| Self::grant_rows(form.acl.rows(), owner, saving, cx)),
                );
            }
        }
        v_flex()
            .gap_2()
            .child(div().id("properties-body").max_h(px(520.)).overflow_y_scroll().pr_2().child(body))
            .when_some(problem, |this, problem| this.child(div().text_sm().text_color(theme.danger).child(problem)))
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
    let view = cx.new(|cx: &mut Context<PropertiesView>| {
        let (from, key) = (bucket.clone(), item.key.clone());
        let task = if is_folder {
            let usage = app_state::with_session(
                &connection_id,
                move |session| async move { session.usage(&from, &key).await },
                cx,
            );
            cx.spawn_in(window, async move |this, cx| {
                let state = match usage.await {
                    Ok((objects, bytes)) => State::Folder { objects, bytes },
                    Err(error) => State::Failed(error),
                };
                let _ = this.update(cx, |this, cx| {
                    this.state = state;
                    cx.notify();
                });
            })
        } else {
            let found = app_state::with_session(
                &connection_id,
                move |session| async move {
                    let (head, tags, acl) =
                        futures::join!(session.head(&from, &key), session.tags(&from, &key), session.acl(&from, &key));
                    Ok((head?, tags, acl))
                },
                cx,
            );
            cx.spawn_in(window, async move |this, cx| {
                let found = found.await;
                let _ = this.update_in(cx, |this, window, cx| {
                    this.state = match found {
                        Ok((info, tags, acl)) => State::Object(Box::new(ObjectForm::new(info, tags, acl, window, cx))),
                        Err(error) => State::Failed(error),
                    };
                    cx.notify();
                });
            })
        };
        PropertiesView {
            connection_id,
            bucket,
            item,
            state: State::Loading { _task: task },
            dialog: None,
            on_saved: Rc::new(on_saved),
        }
    });
    let opened = view.clone();
    let dialog = window.open_dialog(cx, move |dialog, _, cx| {
        let (editable, saving) = match &view.read(cx).state {
            State::Object(form) => (!form.saving(), form.saving()),
            State::Loading { .. } | State::Failed(_) | State::Folder { .. } => (false, false),
        };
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
    opened.update(cx, |view, _| view.dialog = Some(dialog));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pairs(pairs: &[(&str, &str)]) -> Pairs {
        pairs.iter().map(|&(name, value)| (name.to_owned(), value.to_owned())).collect()
    }

    fn metadata(content_type: &str) -> ObjectMetadata {
        ObjectMetadata { content_type: Some(content_type.to_owned()), ..ObjectMetadata::default() }
    }

    fn everyone() -> Vec<Grant> {
        vec![Grant { grantee: Grantee::Everyone, permission: Permission::Read }]
    }

    fn owned(grants: Vec<Grant>) -> Acl {
        Acl { owner: Some(Owner { id: "me".to_owned(), name: None }), grants }
    }

    /// A plain text object without tags or grants, and no inputs.
    fn form() -> ObjectForm {
        ObjectForm {
            info: ObjectInfo { metadata: metadata("text/plain"), ..ObjectInfo::default() },
            headers: Vec::new(),
            custom: Vec::new(),
            tags: Part::Ready { saved: Vec::new(), rows: Vec::new() },
            acl: Part::Ready { saved: owned(Vec::new()), rows: Vec::new() },
            phase: Phase::Editing { problem: None },
        }
    }

    #[test]
    fn a_save_sends_what_differs_from_what_was_stored_last() {
        let mut form = form();
        assert_eq!(form.changes(metadata("text/plain"), Vec::new(), Vec::new()), Ok(Vec::new()));

        let tags = pairs(&[("team", "a")]);
        let mut changes = form.changes(metadata("text/html"), tags.clone(), everyone()).unwrap();
        let (to_html, to_team_a, to_everyone) =
            (Change::Metadata(metadata("text/html")), Change::Tags(tags.clone()), Change::Acl(owned(everyone())));
        assert_eq!(changes, [to_html, to_team_a, to_everyone]);

        // The tags were refused: metadata is not copied again, the rest is.
        form.stored(changes.remove(0));
        assert_eq!(form.changes(metadata("text/html"), tags.clone(), everyone()), Ok(changes));
        // Going back to what was loaded is a change by now.
        let back = form.changes(metadata("text/plain"), Vec::new(), Vec::new());
        assert_eq!(back, Ok(vec![Change::Metadata(metadata("text/plain"))]));

        form.stored(Change::Tags(tags.clone()));
        form.stored(Change::Acl(owned(everyone())));
        assert_eq!(form.changes(metadata("text/html"), tags, everyone()), Ok(Vec::new()));
        let cleared = form.changes(metadata("text/html"), Vec::new(), Vec::new());
        assert_eq!(cleared, Ok(vec![Change::Tags(Vec::new()), Change::Acl(owned(Vec::new()))]));
    }

    #[test]
    fn parts_that_did_not_load_are_never_sent() {
        let mut form = form();
        form.tags = Part::Unsupported;
        form.acl = Part::Failed("Access denied".to_owned());
        let changes = form.changes(metadata("text/html"), pairs(&[("", "nameless")]), everyone());
        assert_eq!(changes, Ok(vec![Change::Metadata(metadata("text/html"))]));
    }

    #[test]
    fn a_problem_in_a_later_part_holds_back_the_earlier_ones() {
        let nameless = pairs(&[("", "value")]);
        assert!(form().changes(metadata("text/html"), nameless, Vec::new()).is_err());
        let nobody = vec![Grant { grantee: Grantee::Account(String::new()), permission: Permission::Read }];
        assert!(form().changes(metadata("text/html"), Vec::new(), nobody).is_err());
    }
}
