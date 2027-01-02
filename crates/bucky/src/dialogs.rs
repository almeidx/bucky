//! Small dialogs: confirmations, name prompts, link sharing, and error toasts.

use std::collections::HashSet;
use std::rc::Rc;

use bucky_core::error::{Error, ErrorKind};
use bucky_core::listing;
use bucky_core::session::{LinkExpiry, LinkUnit};
use gpui_kit::component::button::{Button, ButtonGroup, ButtonVariant, ButtonVariants};
use gpui_kit::component::dialog::DialogId;
use gpui_kit::component::input::{Input, InputEvent, InputState, NumberInput};
use gpui_kit::component::link::Link;
use gpui_kit::component::notification::Notification;
use gpui_kit::component::{ActiveTheme, Disableable, Selectable, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, ClipboardItem, Context, Entity, IntoElement, ParentElement, Render, SharedString, Styled,
    Subscription, Task, Window, div, px,
};

use crate::app_state::{self, AppState};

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

/// Which Bucky this is and where it comes from.
pub fn about(window: &mut Window, cx: &mut App) {
    window.open_alert_dialog(cx, |alert, _, _| {
        alert.title("Bucky").description(concat!("Version ", env!("CARGO_PKG_VERSION"))).child(
            h_flex().text_sm().child(
                Link::new("about-repository")
                    .href("https://github.com/almeidx/bucky")
                    .child("github.com/almeidx/bucky"),
            ),
        )
    });
}

/// Ask before something destructive; `ok` labels the button that does it.
pub fn confirm_danger(
    title: String,
    description: String,
    ok: &'static str,
    on_confirm: impl Fn(&mut Window, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let on_confirm = Rc::new(on_confirm);
    window.open_alert_dialog(cx, move |alert, _, _| {
        let on_confirm = on_confirm.clone();
        alert
            .title(title.clone())
            .description(description.clone())
            .confirm()
            .ok_text(ok)
            .ok_variant(ButtonVariant::Danger)
            .on_ok(move |_, window, cx| {
                on_confirm(window, cx);
                true
            })
    });
}

/// Ask before `action` ("Uploading", "Pasting") overwrites objects or folders
/// of the same name in the folder `place`. The tab in front may show another.
pub fn confirm_replace(
    names: Vec<String>,
    place: &str,
    action: &str,
    on_confirm: impl Fn(&mut Window, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let title = match names.as_slice() {
        [one] => format!("Replace “{one}”?"),
        many => format!("Replace {} items?", many.len()),
    };
    let description = format!(
        "{} already exist{} in “{place}”. {action} replaces {}.",
        name_list(&names),
        if names.len() == 1 { "s" } else { "" },
        if names.len() == 1 { "it" } else { "them" }
    );
    confirm_danger(title, description, "Replace", on_confirm, window, cx);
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
    confirm_danger(title, description, "Delete", on_confirm, window, cx);
}

type Confirm = Box<dyn Fn(&mut Window, &mut App)>;

struct TypedConfirm {
    input: Entity<InputState>,
    expected: String,
    /// Taken when it runs: a second Enter can come before the dialog is drawn
    /// as closing.
    confirm: Option<Confirm>,
    _subscription: Subscription,
}

impl TypedConfirm {
    fn matches(&self, cx: &App) -> bool {
        self.input.read(cx).value().trim() == self.expected
    }

    fn try_confirm(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if !self.matches(cx) {
            return;
        }
        let Some(confirm) = self.confirm.take() else {
            return;
        };
        window.close_dialog(cx);
        confirm(window, cx);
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
        let subscription = cx.subscribe(&input, |_: &mut TypedConfirm, _, event: &InputEvent, cx| {
            // Redraw the dialog's button as the text changes.
            if matches!(event, InputEvent::Change) {
                cx.notify();
            }
        });
        TypedConfirm { input, expected, confirm: Some(Box::new(on_confirm)), _subscription: subscription }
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
            Self::Path => listing::validate_name(name),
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

enum NamePhase {
    /// `problem` is what was wrong with the name when it was last submitted.
    Editing { problem: Option<SharedString> },
    /// The dialog is closing. A second Enter can come before it is drawn so,
    /// and must not submit again.
    Submitted,
}

struct NameForm {
    input: Entity<InputState>,
    phase: NamePhase,
    initial: String,
    rules: NameRules,
    taken: HashSet<String>,
    submit: Submit,
    _subscription: Subscription,
}

impl NameForm {
    fn try_submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if matches!(self.phase, NamePhase::Submitted) {
            return;
        }
        let name = self.input.read(cx).value().trim().to_owned();
        let problem = self.rules.check(&name).err().map(SharedString::from).or_else(|| {
            (name != self.initial && self.taken.contains(name.trim_end_matches('/')))
                .then(|| SharedString::from(format!("“{name}” already exists here")))
        });
        if problem.is_some() {
            self.phase = NamePhase::Editing { problem };
            cx.notify();
            return;
        }
        self.phase = NamePhase::Submitted;
        window.close_dialog(cx);
        if name != self.initial {
            (self.submit)(name, window, cx);
        }
    }
}

impl Render for NameForm {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let problem = match &self.phase {
            NamePhase::Editing { problem } => problem.clone(),
            NamePhase::Submitted => None,
        };
        v_flex()
            .gap_2()
            .child(Input::new(&self.input))
            .when_some(problem, |this, problem| {
                this.child(div().text_sm().text_color(cx.theme().danger).child(problem))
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
        let subscription = cx.subscribe(&input, |this: &mut NameForm, _, event: &InputEvent, cx| {
            if matches!(event, InputEvent::Change)
                && let NamePhase::Editing { problem } = &mut this.phase
                && problem.take().is_some()
            {
                cx.notify();
            }
        });
        NameForm {
            input,
            phase: NamePhase::Editing { problem: None },
            initial: prompt.initial.clone(),
            rules: prompt.rules,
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

enum LinkPhase {
    /// `failure` is why the last attempt made no link.
    Editing { failure: Option<SharedString> },
    /// A link is being made; dropping the task gives it up.
    Making { _task: Task<()> },
    /// Copied or cancelled. The form outlives this by the dialog's fade-out.
    Closed,
}

struct LinkForm {
    /// The dialog showing the form, set as soon as it is open. A newer dialog
    /// can be on top of it by the time the link is made.
    dialog: Option<DialogId>,
    connection_id: String,
    bucket: String,
    key: String,
    name: SharedString,
    /// With `unit`, the one statement of how long the link works: presets
    /// fill both in, and are shown as chosen while both match.
    amount: Entity<InputState>,
    unit: LinkUnit,
    phase: LinkPhase,
    _subscription: Subscription,
}

impl LinkForm {
    fn expiry(&self, cx: &App) -> Result<LinkExpiry, &'static str> {
        LinkExpiry::parse(&self.amount.read(cx).value(), self.unit)
    }

    fn choose(&mut self, preset: LinkExpiry, window: &mut Window, cx: &mut Context<Self>) {
        self.amount.update(cx, |state, cx| state.set_value(preset.amount.to_string(), window, cx));
        self.set_unit(preset.unit, cx);
    }

    fn set_unit(&mut self, unit: LinkUnit, cx: &mut Context<Self>) {
        self.unit = unit;
        self.edited(cx);
    }

    /// The duration changed: redraw the presets, the expiry line and the
    /// dialog's button, without the last attempt's failure.
    fn edited(&mut self, cx: &mut Context<Self>) {
        if let LinkPhase::Editing { failure } = &mut self.phase {
            *failure = None;
        }
        cx.notify();
    }

    fn close(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.phase = LinkPhase::Closed;
        if let Some(dialog) = self.dialog {
            window.close_dialog_by_id(dialog, cx);
        }
    }

    fn try_submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if !matches!(self.phase, LinkPhase::Editing { .. }) {
            return;
        }
        // The form already shows what is wrong with the duration.
        let Ok(expiry) = self.expiry(cx) else {
            return;
        };
        let (bucket, key) = (self.bucket.clone(), self.key.clone());
        let link = app_state::with_session(
            &self.connection_id,
            move |session| async move { session.presign(&bucket, &key, expiry.duration()).await },
            cx,
        );
        let task = cx.spawn_in(window, async move |this, cx| {
            let result = link.await;
            let _ = this.update_in(cx, |this, window, cx| match result {
                Ok(url) => {
                    cx.write_to_clipboard(ClipboardItem::new_string(url));
                    AppState::global(cx).update(cx, |app, _| {
                        if app.config.settings.link_expiry.last != expiry {
                            app.config.settings.link_expiry.last = expiry;
                            app.save_config();
                        }
                    });
                    this.close(window, cx);
                    window.push_notification(format!("Link copied. It works for {}.", expiry.label()), cx);
                }
                Err(error) => {
                    this.phase = LinkPhase::Editing { failure: Some(error.message().to_owned().into()) };
                    cx.notify();
                }
            });
        });
        self.phase = LinkPhase::Making { _task: task };
        cx.notify();
    }
}

impl Render for LinkForm {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let expiry = self.expiry(cx);
        let chosen_unit = self.unit;
        let (busy, failure) = match &self.phase {
            LinkPhase::Editing { failure } => (false, failure.clone()),
            LinkPhase::Making { .. } => (true, None),
            LinkPhase::Closed => (false, None),
        };
        // Each button has its own handler: a group's handler misses keyboard presses.
        let presets = ButtonGroup::new("link-presets").disabled(busy).children(
            LinkExpiry::PRESETS.iter().enumerate().map(|(ix, &preset)| {
                Button::new(("link-preset", ix))
                    .label(preset.label())
                    .selected(expiry == Ok(preset))
                    .on_click(cx.listener(move |this, _, window, cx| this.choose(preset, window, cx)))
            }),
        );
        let units = ButtonGroup::new("link-units").disabled(busy).children(LinkUnit::ALL.map(|unit| {
            Button::new(unit.label())
                .label(unit.label())
                .selected(unit == chosen_unit)
                .on_click(cx.listener(move |this, _, _, cx| this.set_unit(unit, cx)))
        }));
        let theme = cx.theme();
        let (status, color): (SharedString, _) = match (failure, expiry) {
            (Some(failure), _) => (failure, theme.danger),
            (None, Ok(expiry)) => (format!("Expires {}", expiry.expires()).into(), theme.muted_foreground),
            (None, Err(problem)) => (problem.into(), theme.danger),
        };
        v_flex()
            .gap_3()
            .child(div().text_sm().text_color(theme.muted_foreground).truncate().child(self.name.clone()))
            .child(presets)
            .child(
                h_flex()
                    .gap_2()
                    .child(div().w_24().child(NumberInput::new(&self.amount).stepper(false).disabled(busy)))
                    .child(units),
            )
            .child(div().text_sm().text_color(color).child(status))
    }
}

/// Ask how long a link to the object at `key` should work, then copy one.
/// The dialog opens with the duration used last time.
pub fn copy_link(connection_id: String, bucket: String, key: String, window: &mut Window, cx: &mut App) {
    let last = AppState::global(cx).read(cx).config.settings.link_expiry.last;
    let form = cx.new(|cx| {
        // Up and Down step the amount; it stops at 1 rather than going to 0.
        let amount = cx.new(|cx| InputState::new(window, cx).default_value(last.amount.to_string()).min(1.));
        let subscription = cx.subscribe(&amount, |this: &mut LinkForm, _, event: &InputEvent, cx| {
            if matches!(event, InputEvent::Change) {
                this.edited(cx);
            }
        });
        LinkForm {
            dialog: None,
            connection_id,
            bucket,
            name: listing::key_label(&key).to_owned().into(),
            key,
            amount,
            unit: last.unit,
            phase: LinkPhase::Editing { failure: None },
            _subscription: subscription,
        }
    });
    let (amount, opened_form) = (form.read(cx).amount.clone(), form.clone());
    let dialog = window.open_dialog(cx, move |dialog, _, cx| {
        let (busy, ready) = {
            let form = form.read(cx);
            (matches!(form.phase, LinkPhase::Making { .. }), form.expiry(cx).is_ok())
        };
        let (enter_form, click_form) = (form.clone(), form.clone());
        let (dismiss_form, cancel_form) = (form.clone(), form.clone());
        dialog
            .title("Copy link")
            .w(px(440.))
            // Enter: copy when the duration is valid; never close on a bad one.
            .on_ok(move |_, window, cx| {
                enter_form.update(cx, |form, cx| form.try_submit(window, cx));
                false
            })
            // Escape, the close button and a click outside.
            .on_cancel(move |_, window, cx| {
                dismiss_form.update(cx, |form, cx| form.close(window, cx));
                false
            })
            .child(form.clone())
            .footer(
                h_flex()
                    .justify_end()
                    .gap_2()
                    .child(Button::new("cancel").label("Cancel").on_click(move |_, window, cx| {
                        cancel_form.update(cx, |form, cx| form.close(window, cx));
                    }))
                    .child(Button::new("ok").primary().label("Copy link").loading(busy).disabled(!ready).on_click(
                        move |_, window, cx| {
                            click_form.update(cx, |form, cx| form.try_submit(window, cx));
                        },
                    )),
            )
    });
    opened_form.update(cx, |form, _| form.dialog = Some(dialog));
    // After opening, not before: opening moves focus to the dialog itself, and
    // a dialog still holding it after its first frame hands it to its first
    // tab stop, which here is a preset button rather than the amount.
    amount.update(cx, |state, cx| {
        state.focus(window, cx);
        state.select_all(window, cx);
    });
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;

    use gpui_kit::test::TestWindowExt;
    use gpui_kit::{AnyWindowHandle, TestAppContext, WindowOptions};

    use super::*;

    #[test]
    fn lists_names_briefly() {
        let names = |n: usize| (1..=n).map(|i| format!("f{i}")).collect::<Vec<_>>();
        assert_eq!(name_list(&names(1)), "“f1”");
        assert_eq!(name_list(&names(2)), "“f1” and “f2”");
        assert_eq!(name_list(&names(3)), "“f1”, “f2” and “f3”");
        assert_eq!(name_list(&names(5)), "“f1”, “f2”, “f3” and 2 more");
    }

    struct Empty;

    impl Render for Empty {
        fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
            div().size_full()
        }
    }

    /// A headless window to open dialogs in.
    struct Screen<'a> {
        window: AnyWindowHandle,
        cx: &'a mut TestAppContext,
    }

    impl<'a> Screen<'a> {
        fn new(cx: &'a mut TestAppContext) -> Self {
            cx.update(|cx| {
                gpui_kit::init(cx);
                gpui_kit::open_window(WindowOptions::default(), cx, |_, cx| cx.new(|_| Empty)).detach();
            });
            cx.run_until_parked();
            Self { window: cx.windows()[0], cx }
        }

        /// Draw a frame, run `act` on it, and let what that started settle.
        fn act<R>(&mut self, act: impl FnOnce(&mut Window, &mut App) -> R) -> R {
            let result = self
                .cx
                .update_window(self.window, |_, window, cx| {
                    window.render_frame(cx);
                    act(window, cx)
                })
                .unwrap();
            self.cx.run_until_parked();
            result
        }

        /// [`Self::act`], then the frame that moves the focus into the dialog just opened.
        fn open(&mut self, open: impl FnOnce(&mut Window, &mut App)) {
            self.act(open);
            self.act(|_, _| {});
        }

        fn press(&mut self, key: &str) {
            self.act(|window, cx| window.press(key, cx));
        }

        /// Press `key` again before anything is redrawn.
        fn press_twice(&mut self, key: &str) {
            self.act(|window, cx| {
                window.press(key, cx);
                window.press(key, cx);
            });
        }

        fn has_dialog(&mut self) -> bool {
            self.act(|window, cx| window.has_active_dialog(cx))
        }
    }

    fn rename(screen: &mut Screen, renamed: &Rc<RefCell<Vec<String>>>) {
        let renamed = renamed.clone();
        let prompt = NamePrompt {
            title: "Rename".into(),
            label: "New name".into(),
            initial: "photo.jpg".into(),
            select_stem: true,
            confirm: "Rename".into(),
            rules: NameRules::Path,
            taken: HashSet::from(["taken.jpg".to_owned()]),
        };
        screen.open(|window, cx| prompt_name(prompt, move |name, _, _| renamed.borrow_mut().push(name), window, cx));
    }

    #[gpui_kit::test]
    fn enter_never_deletes(cx: &mut TestAppContext) {
        let mut screen = Screen::new(cx);
        let deleted = Rc::new(RefCell::new(0));
        let ask = |deleted: Rc<RefCell<i32>>| {
            move |window: &mut Window, cx: &mut App| {
                confirm_delete(vec!["a".into()], false, move |_, _| *deleted.borrow_mut() += 1, window, cx);
            }
        };
        screen.open(ask(deleted.clone()));
        screen.press("enter");
        assert_eq!((*deleted.borrow(), screen.has_dialog()), (0, false), "Cancel has the focus");
        screen.open(ask(deleted.clone()));
        screen.act(|window, cx| window.click("ok", cx));
        assert_eq!((*deleted.borrow(), screen.has_dialog()), (1, false));
    }

    #[gpui_kit::test]
    fn enter_submits_a_good_name_once(cx: &mut TestAppContext) {
        let mut screen = Screen::new(cx);
        let renamed = Rc::default();
        rename(&mut screen, &renamed);
        screen.act(|window, cx| window.input("taken", cx));
        screen.press("enter");
        assert!(screen.has_dialog() && renamed.borrow().is_empty(), "the name is taken");
        // The stem is typed over, the extension stays.
        screen.press("home");
        screen.act(|window, cx| window.input("not-", cx));
        screen.press_twice("enter");
        assert_eq!(
            (renamed.borrow().as_slice(), screen.has_dialog()),
            (["not-taken.jpg".to_owned()].as_slice(), false)
        );
    }

    #[gpui_kit::test]
    fn a_typed_confirmation_needs_the_whole_name(cx: &mut TestAppContext) {
        let mut screen = Screen::new(cx);
        let confirmed = Rc::new(RefCell::new(0));
        let count = confirmed.clone();
        screen.open(|window, cx| {
            let confirm = move |_: &mut Window, _: &mut App| *count.borrow_mut() += 1;
            confirm_typed("Delete".into(), "Type it".into(), "photos".into(), "Delete".into(), confirm, window, cx);
        });
        screen.act(|window, cx| window.input("photo", cx));
        screen.press("enter");
        assert_eq!((*confirmed.borrow(), screen.has_dialog()), (0, true));
        screen.act(|window, cx| window.input("s", cx));
        screen.press_twice("enter");
        assert_eq!((*confirmed.borrow(), screen.has_dialog()), (1, false));
    }
}
