//! The Properties dialog: what an object or folder is, and for objects, the
//! headers, custom metadata and tags people can edit.

use std::sync::Arc;

use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::Entry;
use bucky_core::session::{self, ObjectInfo, ObjectMetadata, Session};
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::notification::Notification;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{ActiveTheme, Disableable, Sizable, StyledExt, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, AppContext, Context, Entity, InteractiveElement, IntoElement, ParentElement, Render, SharedString,
    StatefulInteractiveElement, Styled, Task, Window, div, px,
};

use crate::browser::Location;

type Pairs = Vec<(String, String)>;

enum Details {
    Loading,
    Object(ObjectInfo),
    Folder { objects: u64, bytes: u64 },
    Failed(Error),
}

/// Tags load separately: providers without them still get the rest.
enum Tags {
    Loading,
    Ready(Pairs),
    Unsupported,
    Failed(String),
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
    location: Location,
    key: String,
    entry: Entry,
    details: Details,
    tags: Tags,
    session: Option<Arc<Session>>,
    headers: Vec<Entity<InputState>>,
    custom: Vec<Pair>,
    tag_rows: Vec<Pair>,
    saving: bool,
    error: Option<SharedString>,
    on_saved: Box<dyn Fn(&mut App)>,
    _task: Task<()>,
}

impl PropertiesView {
    fn editable(&self) -> bool {
        matches!(self.details, Details::Object(_)) && !self.saving
    }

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

    fn tags_loaded(&mut self, tags: Tags, window: &mut Window, cx: &mut Context<Self>) {
        if let Tags::Ready(pairs) = &tags {
            self.tag_rows = pairs.iter().map(|(n, v)| Pair::new(n, v, "Name", window, cx)).collect();
        }
        self.tags = tags;
    }

    /// The form's values; rows left entirely empty are ignored.
    fn form(&self, cx: &App) -> (ObjectMetadata, Pairs) {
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
        (metadata, pairs(&self.tag_rows))
    }

    fn save(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.saving {
            return;
        }
        let (Details::Object(info), Some(session)) = (&self.details, self.session.clone()) else { return };
        let (metadata, tags) = self.form(cx);
        let old_tags = match &self.tags {
            Tags::Ready(old) => Some(old.clone()),
            _ => None,
        };
        let check = session::validate_custom_metadata(&metadata.custom)
            .and_then(|()| if old_tags.is_some() { session::validate_tags(&tags) } else { Ok(()) });
        if let Err(problem) = check {
            self.error = Some(problem.into());
            cx.notify();
            return;
        }
        let metadata_changed = metadata != info.metadata;
        let tags_changed = old_tags.as_ref().is_some_and(|old| *old != tags);
        if !metadata_changed && !tags_changed {
            window.close_dialog(cx);
            return;
        }
        self.saving = true;
        self.error = None;
        cx.notify();
        let (bucket, key, size) = (self.location.bucket.clone(), self.key.clone(), info.size);
        let work = bucky_core::spawn(async move {
            if metadata_changed {
                session.set_metadata(&bucket, &key, size, &metadata).await?;
            }
            if tags_changed {
                session.set_tags(&bucket, &key, &tags).await?;
            }
            Ok::<_, Error>(())
        });
        self._task = cx.spawn_in(window, async move |this, cx| {
            let result = work.await.unwrap_or_else(|e| Err(Error::new(ErrorKind::Service, e.to_string())));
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

    fn row(label: &'static str, value: impl Into<SharedString>, cx: &App) -> impl IntoElement {
        h_flex()
            .items_start()
            .gap_4()
            .py_1()
            .child(div().w_40().flex_shrink_0().text_sm().text_color(cx.theme().muted_foreground).child(label))
            .child(div().flex_1().min_w_0().text_sm().child(value.into()))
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
}

impl Render for PropertiesView {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        let uri = format!("s3://{}/{}", self.location.bucket, self.key);
        let mut body = v_flex()
            .child(Self::row("Name", self.entry.base_name().to_owned(), cx))
            .child(Self::row("Location", uri, cx));
        let exact = |bytes: u64| format!("{} ({} bytes)", format::size(bytes), format::count(bytes));
        let muted = |text: SharedString| div().py_1().text_sm().text_color(theme.muted_foreground).child(text);
        match &self.details {
            Details::Loading => {
                body = body.child(
                    h_flex()
                        .gap_2()
                        .py_2()
                        .text_sm()
                        .text_color(theme.muted_foreground)
                        .child(Spinner::new().small())
                        .child(if self.entry.is_folder() { "Counting objects…" } else { "Loading…" }),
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
                    body = body.child(Self::row("ETag", etag.clone(), cx));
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
                body = match &self.tags {
                    Tags::Loading => body.child(
                        h_flex()
                            .gap_2()
                            .text_sm()
                            .text_color(theme.muted_foreground)
                            .child(Spinner::new().xsmall())
                            .child("Loading tags…"),
                    ),
                    Tags::Unsupported => body.child(muted("This provider doesn't support tags.".into())),
                    Tags::Failed(message) => body.child(muted(format!("Tags couldn't be loaded: {message}").into())),
                    Tags::Ready(_) => body.child(self.pair_rows(true, cx)),
                };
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
    location: Location,
    key: String,
    entry: Entry,
    session: Task<Result<Arc<Session>, Error>>,
    on_saved: impl Fn(&mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let bucket = location.bucket.clone();
    let is_folder = entry.is_folder();
    let view = cx.new(|cx| {
        let lookup_key = key.clone();
        let task = cx.spawn_in(window, async move |this, cx| {
            let session = match session.await {
                Ok(session) => session,
                Err(error) => {
                    let _ = this.update(cx, |this: &mut PropertiesView, cx| {
                        this.details = Details::Failed(error);
                        cx.notify();
                    });
                    return;
                }
            };
            let _ = this.update(cx, |this: &mut PropertiesView, _| this.session = Some(session.clone()));
            let found = bucky_core::spawn(async move {
                if is_folder {
                    let usage = session.usage(&bucket, &lookup_key).await;
                    (usage.map(|(objects, bytes)| Details::Folder { objects, bytes }), None)
                } else {
                    let (head, tags) =
                        futures::join!(session.head(&bucket, &lookup_key), session.tags(&bucket, &lookup_key));
                    let tags = match tags {
                        Ok(pairs) => Tags::Ready(pairs),
                        Err(e) if e.kind() == ErrorKind::Unsupported => Tags::Unsupported,
                        Err(e) => Tags::Failed(e.message().to_owned()),
                    };
                    (head.map(Details::Object), Some(tags))
                }
            })
            .await;
            let (details, tags) = found.unwrap_or_else(|e| (Err(Error::new(ErrorKind::Service, e.to_string())), None));
            let _ = this.update_in(cx, |this, window, cx| {
                match details {
                    Ok(Details::Object(info)) => this.loaded(info, window, cx),
                    Ok(details) => this.details = details,
                    Err(error) => this.details = Details::Failed(error),
                }
                if let Some(tags) = tags {
                    this.tags_loaded(tags, window, cx);
                }
                cx.notify();
            });
        });
        PropertiesView {
            location,
            key,
            entry,
            details: Details::Loading,
            tags: Tags::Loading,
            session: None,
            headers: Vec::new(),
            custom: Vec::new(),
            tag_rows: Vec::new(),
            saving: false,
            error: None,
            on_saved: Box::new(on_saved),
            _task: task,
        }
    });
    window.open_dialog(cx, move |dialog, _, cx| {
        let state = view.read(cx);
        let (editable, saving, is_object) =
            (state.editable(), state.saving, matches!(state.details, Details::Object(_)));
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
                        .disabled(!editable || !is_object)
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
