//! Small dialogs: confirmations, name prompts, properties, and error toasts.

use std::collections::HashSet;
use std::rc::Rc;
use std::sync::Arc;

use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::{self, Entry};
use bucky_core::session::{ObjectInfo, Session};
use gpui_kit::component::button::{Button, ButtonVariant, ButtonVariants};
use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::notification::Notification;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{ActiveTheme, Sizable, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Context, Entity, IntoElement, ParentElement, Render, SharedString, Styled, Subscription, Task,
    Window, div, px,
};

use crate::browser::Location;

pub fn notify_error(window: &mut Window, cx: &mut App, error: &Error) {
    let title = match error.kind() {
        ErrorKind::Credentials => "Access keys rejected",
        ErrorKind::AccessDenied => "Not allowed",
        ErrorKind::Network => "Connection problem",
        ErrorKind::NotFound => "Not found",
        ErrorKind::Local => "File problem",
        _ => "Something went wrong",
    };
    window.push_notification(Notification::error(error.message().to_owned()).title(title), cx);
}

/// Ask before uploads overwrite objects or folders of the same name.
pub fn confirm_replace(
    names: Vec<String>,
    on_confirm: impl Fn(&mut Window, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let on_confirm = Rc::new(on_confirm);
    let title = match names.as_slice() {
        [one] => format!("Replace “{one}”?"),
        many => format!("Replace {} items?", many.len()),
    };
    let description = format!(
        "{} already exist{} in this folder. Uploading replaces {}.",
        name_list(&names),
        if names.len() == 1 { "s" } else { "" },
        if names.len() == 1 { "it" } else { "them" }
    );
    window.open_alert_dialog(cx, move |alert, _, _| {
        let on_confirm = on_confirm.clone();
        alert
            .title(title.clone())
            .description(description.clone())
            .confirm()
            .ok_text("Replace")
            .ok_variant(ButtonVariant::Danger)
            .on_ok(move |_, window, cx| {
                on_confirm(window, cx);
                true
            })
    });
}

/// Ask before deleting. `folders` says whether any of `names` is a folder,
/// whose contents go too.
pub fn confirm_delete(
    names: Vec<String>,
    folders: bool,
    on_confirm: impl Fn(&mut Window, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let on_confirm = Rc::new(on_confirm);
    let title = match names.as_slice() {
        [one] => format!("Delete “{one}”?"),
        many => format!("Delete {} items?", many.len()),
    };
    let consequence = match (names.len(), folders) {
        (1, true) => "The folder and everything in it will be deleted. This can't be undone.",
        (_, true) => "Folders are deleted with everything in them. This can't be undone.",
        _ => "This can't be undone.",
    };
    let description = if names.len() == 1 {
        consequence.to_owned()
    } else {
        format!("{}. {consequence}", name_list(&names))
    };
    window.open_alert_dialog(cx, move |alert, _, _| {
        let on_confirm = on_confirm.clone();
        alert
            .title(title.clone())
            .description(description.clone())
            .confirm()
            .ok_text("Delete")
            .ok_variant(ButtonVariant::Danger)
            .on_ok(move |_, window, cx| {
                on_confirm(window, cx);
                true
            })
    });
}

/// "a, b and 3 more".
fn name_list(names: &[String]) -> String {
    const SHOWN: usize = 3;
    let quoted: Vec<String> = names.iter().take(SHOWN).map(|n| format!("“{n}”")).collect();
    match names.len() {
        0 => String::new(),
        1 => quoted[0].clone(),
        n if n <= SHOWN => format!("{} and {}", quoted[..n - 1].join(", "), quoted[n - 1]),
        n => format!("{} and {} more", quoted.join(", "), n - SHOWN),
    }
}

pub struct NamePrompt {
    pub title: SharedString,
    pub label: SharedString,
    pub initial: String,
    /// Select the name without its extension, as file managers do.
    pub select_stem: bool,
    pub confirm: SharedString,
    pub allow_slash: bool,
    /// Names already in the folder.
    pub taken: HashSet<String>,
}

type Submit = Rc<dyn Fn(String, &mut Window, &mut App)>;

struct NameForm {
    input: Entity<InputState>,
    error: Option<SharedString>,
    initial: String,
    allow_slash: bool,
    taken: HashSet<String>,
    submit: Submit,
    _subscription: Subscription,
}

impl NameForm {
    fn try_submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let name = self.input.read(cx).value().trim().to_owned();
        let problem = listing::validate_name(&name, self.allow_slash).err().map(SharedString::from).or_else(|| {
            (name != self.initial && self.taken.contains(name.trim_end_matches('/')))
                .then(|| SharedString::from(format!("“{name}” already exists here")))
        });
        if let Some(problem) = problem {
            self.error = Some(problem);
            cx.notify();
            return;
        }
        window.close_dialog(cx);
        if name != self.initial {
            (self.submit)(name, window, cx);
        }
    }
}

impl Render for NameForm {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex()
            .gap_2()
            .child(Input::new(&self.input))
            .when_some(self.error.clone(), |this, error| {
                this.child(div().text_sm().text_color(cx.theme().danger).child(error))
            })
            .when(self.allow_slash, |this| {
                this.child(
                    div()
                        .text_xs()
                        .text_color(cx.theme().muted_foreground)
                        .child("Use “/” to put it in a subfolder."),
                )
            })
    }
}

pub fn prompt_name(
    prompt: NamePrompt,
    submit: impl Fn(String, &mut Window, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let initial = prompt.initial.clone();
    let form = cx.new(|cx| {
        let input = cx.new(|cx| InputState::new(window, cx).default_value(initial.clone()));
        let subscription = cx.subscribe_in(&input, window, |this: &mut NameForm, _, event: &InputEvent, window, cx| {
            match event {
                InputEvent::PressEnter { .. } => this.try_submit(window, cx),
                InputEvent::Change => {
                    if this.error.take().is_some() {
                        cx.notify();
                    }
                }
                _ => {}
            }
        });
        NameForm {
            input,
            error: None,
            initial: prompt.initial.clone(),
            allow_slash: prompt.allow_slash,
            taken: prompt.taken,
            submit: Rc::new(submit),
            _subscription: subscription,
        }
    });
    let input = form.read(cx).input.clone();
    let select_stem = prompt.select_stem;
    input.update(cx, |state, cx| {
        state.focus(window, cx);
        let stem = if select_stem { initial.rfind('.').filter(|&i| i > 0) } else { None };
        match stem {
            Some(end) => state.set_selected_range(0..end, cx),
            None => state.select_all(window, cx),
        }
    });
    let (title, label, confirm) = (prompt.title, prompt.label, prompt.confirm);
    window.open_dialog(cx, move |dialog, _, cx| {
        let submit_form = form.clone();
        dialog
            .title(title.clone())
            .w(px(440.))
            .child(
                v_flex()
                    .gap_2()
                    .child(div().text_sm().text_color(cx.theme().muted_foreground).child(label.clone()))
                    .child(form.clone()),
            )
            .footer(
                h_flex()
                    .justify_end()
                    .gap_2()
                    .child(Button::new("cancel").label("Cancel").on_click(|_, window, cx| window.close_dialog(cx)))
                    .child(Button::new("ok").primary().label(confirm.clone()).on_click(move |_, window, cx| {
                        submit_form.update(cx, |form, cx| form.try_submit(window, cx));
                    })),
            )
    });
}

enum Details {
    Loading,
    Object(ObjectInfo),
    Folder { objects: u64, bytes: u64 },
    Failed(Error),
}

struct PropertiesView {
    location: Location,
    key: String,
    entry: Entry,
    details: Details,
    _task: Task<()>,
}

impl PropertiesView {
    fn row(label: &'static str, value: impl Into<SharedString>, cx: &App) -> impl IntoElement {
        h_flex()
            .items_start()
            .gap_4()
            .py_1()
            .child(div().w_32().flex_shrink_0().text_sm().text_color(cx.theme().muted_foreground).child(label))
            .child(div().flex_1().min_w_0().text_sm().child(value.into()))
    }
}

impl Render for PropertiesView {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let uri = format!("s3://{}/{}", self.location.bucket, self.key);
        let mut rows = v_flex()
            .child(Self::row("Name", self.entry.base_name().to_owned(), cx))
            .child(Self::row("Location", uri, cx));
        let exact = |bytes: u64| format!("{} ({} bytes)", format::size(bytes), format::count(bytes));
        match &self.details {
            Details::Loading => {
                rows = rows.child(
                    h_flex()
                        .gap_2()
                        .py_2()
                        .text_sm()
                        .text_color(cx.theme().muted_foreground)
                        .child(Spinner::new().small())
                        .child(if self.entry.is_folder() { "Counting objects…" } else { "Loading…" }),
                );
            }
            Details::Failed(error) => {
                rows = rows.child(div().py_2().text_sm().text_color(cx.theme().danger).child(error.message().to_owned()));
            }
            Details::Folder { objects, bytes } => {
                rows = rows
                    .child(Self::row("Contains", format::plural(*objects, "object", "objects"), cx))
                    .child(Self::row("Total size", exact(*bytes), cx));
            }
            Details::Object(info) => {
                rows = rows.child(Self::row("Size", exact(info.size), cx));
                if let Some(modified) = info.modified {
                    rows = rows.child(Self::row("Modified", format::datetime(modified), cx));
                }
                if let Some(content_type) = &info.content_type {
                    rows = rows.child(Self::row("Content type", content_type.clone(), cx));
                }
                if let Some(class) = &info.storage_class {
                    rows = rows.child(Self::row("Storage class", class.clone(), cx));
                }
                if let Some(etag) = &info.etag {
                    rows = rows.child(Self::row("ETag", etag.clone(), cx));
                }
                for (key, value) in &info.metadata {
                    rows = rows.child(
                        h_flex()
                            .items_start()
                            .gap_4()
                            .py_1()
                            .child(
                                div()
                                    .w_32()
                                    .flex_shrink_0()
                                    .truncate()
                                    .text_sm()
                                    .text_color(cx.theme().muted_foreground)
                                    .child(SharedString::from(key.clone())),
                            )
                            .child(div().flex_1().min_w_0().text_sm().child(SharedString::from(value.clone()))),
                    );
                }
            }
        }
        rows
    }
}

pub fn show_properties(
    location: Location,
    key: String,
    entry: Entry,
    session: Task<Result<Arc<Session>, Error>>,
    window: &mut Window,
    cx: &mut App,
) {
    let bucket = location.bucket.clone();
    let is_folder = entry.is_folder();
    let view = cx.new(|cx| {
        let lookup_key = key.clone();
        let task = cx.spawn(async move |this, cx| {
            let details = match session.await {
                Ok(session) => bucky_core::spawn(async move {
                    if is_folder {
                        session.usage(&bucket, &lookup_key).await.map(|(objects, bytes)| Details::Folder { objects, bytes })
                    } else {
                        session.head(&bucket, &lookup_key).await.map(Details::Object)
                    }
                })
                .await
                .unwrap_or_else(|e| Err(Error::new(ErrorKind::Service, e.to_string()))),
                Err(error) => Err(error),
            };
            let _ = this.update(cx, |this: &mut PropertiesView, cx| {
                this.details = details.unwrap_or_else(Details::Failed);
                cx.notify();
            });
        });
        PropertiesView { location, key, entry, details: Details::Loading, _task: task }
    });
    window.open_dialog(cx, move |dialog, _, _| {
        dialog
            .title("Properties")
            .w(px(520.))
            .child(view.clone())
            .footer(
                h_flex()
                    .justify_end()
                    .child(Button::new("close").label("Close").on_click(|_, window, cx| window.close_dialog(cx))),
            )
    });
}

#[cfg(test)]
mod tests {
    use super::name_list;

    #[test]
    fn lists_names_briefly() {
        let names = |n: usize| (1..=n).map(|i| format!("f{i}")).collect::<Vec<_>>();
        assert_eq!(name_list(&names(1)), "“f1”");
        assert_eq!(name_list(&names(2)), "“f1” and “f2”");
        assert_eq!(name_list(&names(3)), "“f1”, “f2” and “f3”");
        assert_eq!(name_list(&names(5)), "“f1”, “f2”, “f3” and 2 more");
    }
}
