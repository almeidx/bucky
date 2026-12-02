//! Small dialogs: confirmations, name prompts, and error toasts.

use std::collections::HashSet;
use std::rc::Rc;

use bucky_core::error::{Error, ErrorKind};
use bucky_core::listing;
use gpui_kit::component::button::{Button, ButtonVariant, ButtonVariants};
use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::notification::Notification;
use gpui_kit::component::{ActiveTheme, Disableable, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Context, Entity, IntoElement, ParentElement, Render, SharedString, Styled, Subscription, Window,
    div, px,
};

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
    let description =
        if names.len() == 1 { consequence.to_owned() } else { format!("{}. {consequence}", name_list(&names)) };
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

/// Ask before deleting an empty bucket.
pub fn confirm_delete_empty_bucket(
    bucket: String,
    on_confirm: impl Fn(&mut Window, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let on_confirm = Rc::new(on_confirm);
    let title = format!("Delete bucket “{bucket}”?");
    window.open_alert_dialog(cx, move |alert, _, _| {
        let on_confirm = on_confirm.clone();
        alert
            .title(title.clone())
            .description("The bucket is empty. Its name may be taken by someone else once it's gone.")
            .confirm()
            .ok_text("Delete")
            .ok_variant(ButtonVariant::Danger)
            .on_ok(move |_, window, cx| {
                on_confirm(window, cx);
                true
            })
    });
}

type Confirm = Rc<dyn Fn(&mut Window, &mut App)>;

struct TypedConfirm {
    input: Entity<InputState>,
    expected: String,
    confirm: Confirm,
    /// Enter can arrive both as the input's event and the dialog's action.
    done: bool,
    _subscription: Subscription,
}

impl TypedConfirm {
    fn matches(&self, cx: &App) -> bool {
        self.input.read(cx).value().trim() == self.expected
    }

    fn try_confirm(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.done || !self.matches(cx) {
            return;
        }
        self.done = true;
        window.close_dialog(cx);
        (self.confirm)(window, cx);
    }
}

impl Render for TypedConfirm {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        Input::new(&self.input)
    }
}

/// Ask before something destructive and broad: confirming only works once
/// `expected` has been typed.
pub fn confirm_typed(
    title: String,
    description: SharedString,
    expected: String,
    confirm: SharedString,
    on_confirm: impl Fn(&mut Window, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let placeholder = expected.clone();
    let form = cx.new(|cx| {
        let input = cx.new(|cx| InputState::new(window, cx).placeholder(placeholder));
        let subscription =
            cx.subscribe_in(&input, window, |this: &mut TypedConfirm, _, event: &InputEvent, window, cx| match event {
                InputEvent::PressEnter { .. } => this.try_confirm(window, cx),
                // Redraw the dialog's button as the text changes.
                InputEvent::Change => cx.notify(),
                _ => {}
            });
        TypedConfirm { input, expected, confirm: Rc::new(on_confirm), done: false, _subscription: subscription }
    });
    form.read(cx).input.clone().update(cx, |state, cx| state.focus(window, cx));
    window.open_dialog(cx, move |dialog, _, cx| {
        let ready = form.read(cx).matches(cx);
        let (enter_form, click_form) = (form.clone(), form.clone());
        dialog
            .title(title.clone())
            .w(px(460.))
            .on_ok(move |_, window, cx| {
                enter_form.update(cx, |form, cx| form.try_confirm(window, cx));
                false
            })
            .child(
                v_flex()
                    .gap_3()
                    .child(div().text_sm().text_color(cx.theme().muted_foreground).child(description.clone()))
                    .child(form.clone()),
            )
            .footer(
                h_flex()
                    .justify_end()
                    .gap_2()
                    .child(Button::new("cancel").label("Cancel").on_click(|_, window, cx| window.close_dialog(cx)))
                    .child(
                        Button::new("ok")
                            .with_variant(ButtonVariant::Danger)
                            .label(confirm.clone())
                            .disabled(!ready)
                            .on_click(move |_, window, cx| {
                                click_form.update(cx, |form, cx| form.try_confirm(window, cx));
                            }),
                    ),
            )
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

/// What a prompted name names, which decides what it may contain.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum NameRules {
    /// An object or folder name; "/" puts it in a subfolder.
    Path,
    /// A bucket.
    Bucket,
}

impl NameRules {
    fn check(self, name: &str) -> Result<(), &'static str> {
        match self {
            Self::Path => listing::validate_name(name, true),
            Self::Bucket => listing::validate_bucket_name(name),
        }
    }

    fn hint(self) -> &'static str {
        match self {
            Self::Path => "Use “/” to put it in a subfolder.",
            Self::Bucket => "3–63 lowercase letters, digits, “-” and “.”. Bucket names are unique across the provider.",
        }
    }
}

pub struct NamePrompt {
    pub title: SharedString,
    pub label: SharedString,
    pub initial: String,
    /// Select the name without its extension, as file managers do.
    pub select_stem: bool,
    pub confirm: SharedString,
    pub rules: NameRules,
    /// Names already in the folder.
    pub taken: HashSet<String>,
}

type Submit = Rc<dyn Fn(String, &mut Window, &mut App)>;

struct NameForm {
    input: Entity<InputState>,
    error: Option<SharedString>,
    initial: String,
    rules: NameRules,
    taken: HashSet<String>,
    submit: Submit,
    /// Enter reaches the form twice (the input's own event and the dialog's
    /// confirm action); only the first submits.
    submitted: bool,
    _subscription: Subscription,
}

impl NameForm {
    fn try_submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.submitted {
            return;
        }
        let name = self.input.read(cx).value().trim().to_owned();
        let problem = self.rules.check(&name).err().map(SharedString::from).or_else(|| {
            (name != self.initial && self.taken.contains(name.trim_end_matches('/')))
                .then(|| SharedString::from(format!("“{name}” already exists here")))
        });
        if let Some(problem) = problem {
            self.error = Some(problem);
            cx.notify();
            return;
        }
        self.submitted = true;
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
            .child(div().text_xs().text_color(cx.theme().muted_foreground).child(self.rules.hint()))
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
        let subscription =
            cx.subscribe_in(&input, window, |this: &mut NameForm, _, event: &InputEvent, window, cx| match event {
                InputEvent::PressEnter { .. } => this.try_submit(window, cx),
                InputEvent::Change if this.error.take().is_some() => {
                    cx.notify();
                }
                _ => {}
            });
        NameForm {
            input,
            error: None,
            initial: prompt.initial.clone(),
            rules: prompt.rules,
            taken: prompt.taken,
            submit: Rc::new(submit),
            submitted: false,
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
        let enter_form = form.clone();
        dialog
            .title(title.clone())
            .w(px(440.))
            // Enter: submit when the name is valid; never close on a bad one.
            .on_ok(move |_, window, cx| {
                enter_form.update(cx, |form, cx| form.try_submit(window, cx));
                false
            })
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
