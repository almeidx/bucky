//! Light, dark, or following the desktop.

use bucky_core::config::ThemeMode;
use gpui_kit::component::{Theme, ThemeMode as KitMode};
use gpui_kit::{App, Window, WindowAppearance};

use crate::app_state::AppState;

/// Apply the saved choice; with "match system", read the window's appearance.
pub fn apply(window: Option<&mut Window>, cx: &mut App) {
    let mode = AppState::global(cx).read(cx).config.settings.theme;
    let kit = match mode {
        ThemeMode::Light => KitMode::Light,
        ThemeMode::Dark => KitMode::Dark,
        ThemeMode::System => {
            let appearance = window.as_ref().map_or_else(|| cx.window_appearance(), |w| w.appearance());
            match appearance {
                WindowAppearance::Dark | WindowAppearance::VibrantDark => KitMode::Dark,
                _ => KitMode::Light,
            }
        }
    };
    if Theme::global(cx).mode != kit {
        Theme::change(kit, window, cx);
    }
}

pub fn set_mode(mode: ThemeMode, window: &mut Window, cx: &mut App) {
    AppState::global(cx).update(cx, |app, _| {
        app.config.settings.theme = mode;
        app.save_config();
    });
    apply(Some(window), cx);
}
