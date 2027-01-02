//! The Properties dialog: what an object or folder is, and for objects, the
//! headers, custom metadata, tags and permissions people can edit.

use std::rc::Rc;

use bucky_core::acl::{self, Acl, Grant, Grantee, Owner, Permission};
use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::key_label;
use bucky_core::session::{self, ObjectInfo, ObjectMetadata, Session};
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

/// What the provider has for a part of the object, as far as the dialog knows.
enum Saved<T> {
    Known(T),
    /// A request that may have replaced this value failed, and what came of it
    /// could not be read.
    Unsure(T),
}

impl<T: Default> Saved<T> {
    fn last_known(&self) -> &T {
        match self {
            Self::Known(value) | Self::Unsure(value) => value,
        }
    }

    fn doubt(&mut self) {
        if let Self::Known(value) = self {
            *self = Self::Unsure(std::mem::take(value));
        }
    }

    /// Take over a value just read. A known one stays: the provider may spell
    /// what was sent differently, such as metadata names in lower case.
    fn settle(&mut self, read: T) {
        if let Self::Unsure(_) = self {
            *self = Self::Known(read);
        }
    }
}

/// A part that not every provider has, or lets everyone read: the rest of the
/// object can be edited without it.
enum Part<T, Row> {
    Ready { saved: Saved<T>, rows: Vec<Row> },
    Unsupported,
    Failed(String),
}

impl<T, Row> Part<T, Row> {
    fn new(loaded: Result<T, Error>, rows: impl FnOnce(&T) -> Vec<Row>) -> Self {
        match loaded {
            Ok(value) => Self::Ready { rows: rows(&value), saved: Saved::Known(value) },
            Err(e) if e.kind() == ErrorKind::Unsupported => Self::Unsupported,
            Err(e) => Self::Failed(e.message().to_owned()),
        }
    }

    fn saved(&self) -> Option<&Saved<T>> {
        match self {
            Self::Ready { saved, .. } => Some(saved),
            Self::Unsupported | Self::Failed(_) => None,
        }
    }

    fn saved_mut(&mut self) -> Option<&mut Saved<T>> {
        match self {
            Self::Ready { saved, .. } => Some(saved),
            Self::Unsupported | Self::Failed(_) => None,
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

/// An object as it was read.
struct Found {
    info: ObjectInfo,
    tags: Result<Pairs, Error>,
    acl: Result<Acl, Error>,
}

impl Found {
    async fn read(session: &Session, bucket: &str, key: &str) -> Result<Self, Error> {
        let (info, tags, acl) = futures::join!(
            session.in_time(session.head(bucket, key)),
            session.in_time(session.tags(bucket, key)),
            session.in_time(session.acl(bucket, key)),
        );
        Ok(Self { info: info?, tags, acl })
    }
}

/// One step of a save, with the value it stores.
#[derive(Debug, PartialEq)]
enum Change {
    Metadata(ObjectMetadata),
    Tags(Pairs),
    Acl(Acl),
}

/// A save that stopped at an error.
struct Failure {
    stored: Vec<Change>,
    /// The step that failed; none when there was no connection to send it on.
    tried: Option<Change>,
    /// The object after the failure, if it could be read.
    found: Option<Found>,
    error: Error,
}

impl Failure {
    /// Whether the folder's list may be out of date. Storing metadata copies
    /// the object and then restores its grants, so it can fail halfway.
    fn may_have_written(&self) -> bool {
        !self.stored.is_empty() || matches!(self.tried, Some(Change::Metadata(_)))
    }

    /// What to tell the user, given the permissions the dialog knew of. A copy
    /// is written private and may have stopped before others got their access
    /// back.
    fn message(&self, known: Option<&Acl>) -> String {
        let shared = known.filter(|acl| !acl.is_private());
        let kept = |acl: &Acl| {
            self.found.as_ref().is_some_and(|found| matches!(&found.acl, Ok(now) if now.grants == acl.grants))
        };
        let error = self.error.message();
        if matches!(self.tried, Some(Change::Metadata(_))) && shared.is_some_and(|acl| !kept(acl)) {
            format!("{error}. The permissions may have been reset; open Properties again to check them.")
        } else {
            error.to_owned()
        }
    }
}

/// Send `changes` in order, up to the first that fails. `send` hands the
/// change back with its result.
async fn send_all<Sent>(changes: Vec<Change>, send: impl Fn(Change) -> Sent) -> Result<(), Box<Failure>>
where
    Sent: Future<Output = (Change, Result<(), Error>)>,
{
    let mut stored = Vec::new();
    for change in changes {
        let (change, sent) = send(change).await;
        if let Err(error) = sent {
            return Err(Box::new(Failure { stored, tried: Some(change), found: None, error }));
        }
        stored.push(change);
    }
    Ok(())
}

enum Phase {
    Editing {
        problem: Option<SharedString>,
    },
    Saving,
    /// The dialog was closed during the save, which goes on without it.
    Closed,
}

/// A loaded object: each part as the provider has it, next to its inputs.
struct ObjectForm {
    /// What can't be edited; the metadata in it is moved to `metadata`.
    info: ObjectInfo,
    metadata: Saved<ObjectMetadata>,
    headers: Vec<Entity<InputState>>,
    custom: Vec<Pair>,
    tags: Part<Pairs, Pair>,
    acl: Part<Acl, GrantRow>,
    phase: Phase,
}

impl ObjectForm {
    fn new(found: Found, window: &mut Window, cx: &mut App) -> Self {
        let Found { mut info, tags, acl } = found;
        let metadata = std::mem::take(&mut info.metadata);
        let mut current = metadata.clone();
        let headers = HEADERS
            .iter()
            .map(|header| {
                let value = (header.field)(&mut current).clone().unwrap_or_default();
                cx.new(|cx| InputState::new(window, cx).default_value(value).placeholder(header.hint))
            })
            .collect();
        let mut pairs =
            |pairs: &Pairs| pairs.iter().map(|(n, v)| Pair::new(n, v, "Name", window, cx)).collect::<Vec<_>>();
        let custom = pairs(&metadata.custom);
        let tags = Part::new(tags, pairs);
        let acl = Part::new(acl, |acl| acl.grants.iter().map(|grant| GrantRow::of(grant, window, cx)).collect());
        let phase = Phase::Editing { problem: None };
        Self { info, metadata: Saved::Known(metadata), headers, custom, tags, acl, phase }
    }

    fn saving(&self) -> bool {
        matches!(self.phase, Phase::Saving | Phase::Closed)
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
    /// A part whose saved value is unsure is sent whatever its value.
    fn changes(&self, metadata: ObjectMetadata, tags: Pairs, grants: Vec<Grant>) -> Result<Vec<Change>, String> {
        let mut changes = Vec::new();
        session::validate_custom_metadata(&metadata.custom)?;
        if !matches!(&self.metadata, Saved::Known(saved) if *saved == metadata) {
            changes.push(Change::Metadata(metadata));
        }
        if let Part::Ready { saved, .. } = &self.tags {
            session::validate_tags(&tags)?;
            if !matches!(saved, Saved::Known(saved) if *saved == tags) {
                changes.push(Change::Tags(tags));
            }
        }
        if let Part::Ready { saved, .. } = &self.acl {
            acl::validate_grants(&grants)?;
            if !matches!(saved, Saved::Known(saved) if saved.grants == grants) {
                changes.push(Change::Acl(Acl { owner: saved.last_known().owner.clone(), grants }));
            }
        }
        Ok(changes)
    }

    /// The provider has this change now, so later edits compare with it.
    fn stored(&mut self, change: Change) {
        match change {
            Change::Metadata(metadata) => self.metadata = Saved::Known(metadata),
            Change::Tags(tags) => {
                if let Some(saved) = self.tags.saved_mut() {
                    *saved = Saved::Known(tags);
                }
            }
            Change::Acl(acl) => {
                if let Some(saved) = self.acl.saved_mut() {
                    *saved = Saved::Known(acl);
                }
            }
        }
    }

    /// Back to editing after a save that failed, with what the user typed.
    fn save_failed(&mut self, failure: Failure) {
        let problem = failure.message(self.acl.saved().map(Saved::last_known));
        let Failure { stored, tried, found, .. } = failure;
        for change in stored {
            self.stored(change);
        }
        match tried {
            // The grants may be gone as well, but whether the copy or somebody else took them
            // away can't be told. They count as unchanged, so only an edit by the user sends them.
            Some(Change::Metadata(_)) => self.metadata.doubt(),
            Some(Change::Tags(_)) => self.tags.saved_mut().into_iter().for_each(Saved::doubt),
            Some(Change::Acl(_)) => self.acl.saved_mut().into_iter().for_each(Saved::doubt),
            None => {}
        }
        if let Some(Found { mut info, tags, acl }) = found {
            self.metadata.settle(std::mem::take(&mut info.metadata));
            self.info = info;
            if let (Some(saved), Ok(tags)) = (self.tags.saved_mut(), tags) {
                saved.settle(tags);
            }
            if let (Some(saved), Ok(acl)) = (self.acl.saved_mut(), acl) {
                saved.settle(acl);
            }
        }
        self.phase = Phase::Editing { problem: Some(problem.into()) };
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
            State::Object(form) if matches!(form.phase, Phase::Editing { .. }) => Some(form),
            _ => None,
        }
    }

    fn grant_mut(&mut self, ix: usize) -> Option<&mut GrantRow> {
        self.editing()?.acl.rows_mut()?.get_mut(ix)
    }

    /// The user closed the dialog, by whatever means.
    fn dismissed(&mut self) {
        if let State::Object(form) = &mut self.state
            && matches!(form.phase, Phase::Saving)
        {
            form.phase = Phase::Closed;
        }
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
        let known_acl = form.acl.saved().map(|saved| saved.last_known().clone());
        let (bucket, key) = (self.bucket.clone(), self.item.key.clone());
        let work = app_state::with_session(
            &self.connection_id,
            move |session| async move {
                let (session, bucket, key) = (&session, &bucket, &key);
                let send = |change| async move {
                    let sent = match &change {
                        Change::Metadata(metadata) => session.set_metadata(bucket, key, size, metadata).await,
                        Change::Tags(tags) => session.set_tags(bucket, key, tags).await,
                        Change::Acl(acl) => session.set_acl(bucket, key, acl).await,
                    };
                    (change, sent)
                };
                let mut ended = send_all(changes, send).await;
                if let Err(failure) = &mut ended {
                    failure.found = Found::read(session, bucket, key).await.ok();
                }
                Ok(ended)
            },
            cx,
        );
        let on_saved = self.on_saved.clone();
        let name = key_label(&self.item.key).to_owned();
        // Not held by the view: closing the dialog doesn't stop the requests,
        // and what they change still has to show in the folder.
        cx.spawn_in(window, async move |this, cx| {
            let ended = work
                .await
                .unwrap_or_else(|error| Err(Box::new(Failure { stored: Vec::new(), tried: None, found: None, error })));
            let _ = cx.update(|window, cx| {
                if ended.as_ref().err().is_none_or(|failure| failure.may_have_written()) {
                    on_saved(cx);
                }
                // A closed dialog fades out for a moment, so the view may still be there.
                let open = this.upgrade().filter(|view| match &view.read(cx).state {
                    State::Object(form) => matches!(form.phase, Phase::Saving),
                    State::Loading { .. } | State::Failed(_) | State::Folder { .. } => false,
                });
                match (open, ended) {
                    (Some(view), ended) => view.update(cx, |view, cx| view.save_ended(ended, window, cx)),
                    (None, Ok(())) => {}
                    (None, Err(failure)) => window.push_notification(
                        Notification::error(failure.message(known_acl.as_ref()))
                            .title(format!("Couldn't save all properties of “{name}”")),
                        cx,
                    ),
                }
            });
        })
        .detach();
    }

    fn save_ended(&mut self, ended: Result<(), Box<Failure>>, window: &mut Window, cx: &mut Context<Self>) {
        let State::Object(form) = &mut self.state else { return };
        match ended {
            Ok(()) => {
                // The form stays in `Saving` while the dialog closes, so another Enter sends nothing.
                self.close(window, cx);
                window.push_notification(Notification::success("Properties saved").autohide(true), cx);
            }
            Err(failure) => {
                form.save_failed(*failure);
                cx.notify();
            }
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
                let owner = form.acl.saved().and_then(|saved| saved.last_known().owner.as_ref());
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
                move |session| async move { Found::read(&session, &from, &key).await },
                cx,
            );
            cx.spawn_in(window, async move |this, cx| {
                let found = found.await;
                let _ = this.update_in(cx, |this, window, cx| {
                    this.state = match found {
                        Ok(found) => State::Object(Box::new(ObjectForm::new(found, window, cx))),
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
        let (save_view, cancel_view, dismissed_view) = (view.clone(), view.clone(), view.clone());
        let footer = if is_folder {
            h_flex()
                .justify_end()
                .child(Button::new("close").label("Close").on_click(|_, window, cx| window.close_dialog(cx)))
        } else {
            h_flex()
                .justify_end()
                .gap_2()
                .child(Button::new("cancel").label("Cancel").on_click(move |_, window, cx| {
                    cancel_view.update(cx, |view, cx| {
                        view.dismissed();
                        view.close(window, cx);
                    })
                }))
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
            .on_cancel(move |_, _, cx| {
                dismissed_view.update(cx, |view, _| view.dismissed());
                true
            })
            .child(view.clone())
            .footer(footer)
    });
    opened.update(cx, |view, _| view.dialog = Some(dialog));
}

#[cfg(test)]
mod tests {
    use std::cell::Cell;

    use futures::executor::block_on;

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
            info: ObjectInfo::default(),
            metadata: Saved::Known(metadata("text/plain")),
            headers: Vec::new(),
            custom: Vec::new(),
            tags: Part::Ready { saved: Saved::Known(Vec::new()), rows: Vec::new() },
            acl: Part::Ready { saved: Saved::Known(owned(Vec::new())), rows: Vec::new() },
            phase: Phase::Saving,
        }
    }

    /// Send `changes` to a provider that refuses the one `refuse` picks.
    /// Returns the steps it saw, too.
    fn send(changes: Vec<Change>, refuse: fn(&Change) -> bool) -> (Failure, usize) {
        let seen = Cell::new(0);
        let sent = send_all(changes, |change| {
            seen.set(seen.get() + 1);
            let answer = if refuse(&change) { Err(Error::invalid("Refused")) } else { Ok(()) };
            std::future::ready((change, answer))
        });
        (*block_on(sent).err().unwrap(), seen.get())
    }

    fn found(metadata: ObjectMetadata, tags: Pairs, grants: Vec<Grant>) -> Option<Found> {
        Some(Found { info: ObjectInfo { metadata, ..ObjectInfo::default() }, tags: Ok(tags), acl: Ok(owned(grants)) })
    }

    #[test]
    fn a_save_after_refused_tags_sends_only_what_is_left() {
        let mut form = form();
        assert_eq!(form.changes(metadata("text/plain"), Vec::new(), Vec::new()), Ok(Vec::new()));

        let html = ObjectMetadata { custom: pairs(&[("Owner", "me")]), ..metadata("text/html") };
        let tags = pairs(&[("team", "a")]);
        let changes = form.changes(html.clone(), tags.clone(), everyone()).unwrap();
        let left = [Change::Tags(tags.clone()), Change::Acl(owned(everyone()))];
        assert_eq!(changes[0], Change::Metadata(html.clone()));
        assert_eq!(changes[1..], left);

        let (mut failure, seen) = send(changes, |change| matches!(change, Change::Tags(_)));
        assert_eq!(seen, 2, "nothing is sent after a refusal");
        assert!(failure.may_have_written());
        // Read again, the metadata name is in lower case; that is no reason to copy the object again.
        let lower = ObjectMetadata { custom: pairs(&[("owner", "me")]), ..metadata("text/html") };
        failure.found = found(lower, Vec::new(), Vec::new());
        form.save_failed(failure);
        assert_eq!(form.changes(html, tags, everyone()).unwrap(), left);
        // Going back to what was loaded is a change by now.
        let back = form.changes(metadata("text/plain"), Vec::new(), Vec::new());
        assert_eq!(back, Ok(vec![Change::Metadata(metadata("text/plain"))]));
    }

    /// A public object whose metadata step failed, and how it was found then.
    fn metadata_failed(found: Option<Found>) -> ObjectForm {
        let mut form = form();
        form.stored(Change::Acl(owned(everyone())));
        let changes = form.changes(metadata("text/html"), Vec::new(), everyone()).unwrap();
        let (mut failure, _) = send(changes, |_| true);
        assert!(failure.may_have_written());
        failure.found = found;
        form.save_failed(failure);
        form
    }

    fn warns_about_permissions(form: &ObjectForm) -> bool {
        matches!(&form.phase, Phase::Editing { problem: Some(problem) } if problem.contains("permissions"))
    }

    #[test]
    fn a_failed_metadata_step_is_judged_by_reading_the_object_again() {
        let copied = metadata_failed(found(metadata("text/html"), Vec::new(), everyone()));
        assert_eq!(copied.changes(metadata("text/html"), Vec::new(), everyone()), Ok(Vec::new()));
        let refused = metadata_failed(found(metadata("text/plain"), Vec::new(), everyone()));
        assert_eq!(refused.changes(metadata("text/plain"), Vec::new(), everyone()), Ok(Vec::new()));
        // Unknown is not unchanged.
        let back = metadata_failed(None).changes(metadata("text/plain"), Vec::new(), everyone());
        assert_eq!(back, Ok(vec![Change::Metadata(metadata("text/plain"))]));
    }

    #[test]
    fn lost_grants_are_reported_and_only_sent_when_edited() {
        // Somebody else may have made the object private, so sending what the dialog shows could publish it.
        let mut unread = found(metadata("text/html"), Vec::new(), everyone()).unwrap();
        unread.acl = Err(Error::invalid("Refused"));
        for found in [None, Some(unread), found(metadata("text/html"), Vec::new(), Vec::new())] {
            let form = metadata_failed(found);
            assert!(warns_about_permissions(&form));
            let css = metadata("text/css");
            let unedited = form.changes(css.clone(), Vec::new(), everyone());
            assert_eq!(unedited, Ok(vec![Change::Metadata(css.clone())]));
            let mut grants = everyone();
            grants[0].permission = Permission::ReadAcl;
            let edited = form.changes(css.clone(), Vec::new(), grants.clone());
            assert_eq!(edited, Ok(vec![Change::Metadata(css), Change::Acl(owned(grants))]));
        }
        // No warning when the grants are still there, only the tags failed, or there was nothing to lose.
        let kept = metadata_failed(found(metadata("text/html"), Vec::new(), everyone()));
        let (mut public, mut private) = (form(), form());
        public.stored(Change::Acl(owned(everyone())));
        public.save_failed(send(vec![Change::Tags(Vec::new())], |_| true).0);
        private.save_failed(send(vec![Change::Metadata(metadata("text/html"))], |_| true).0);
        for form in [kept, public, private] {
            assert!(!warns_about_permissions(&form));
        }
    }

    #[test]
    fn an_edit_that_may_be_stored_is_never_taken_for_unchanged() {
        let mut form = form();
        form.save_failed(send(vec![Change::Tags(pairs(&[("team", "a")]))], |_| true).0);
        form.save_failed(send(vec![Change::Acl(owned(everyone()))], |_| true).0);
        let back = form.changes(metadata("text/plain"), Vec::new(), Vec::new());
        assert_eq!(back, Ok(vec![Change::Tags(Vec::new()), Change::Acl(owned(Vec::new()))]));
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
