mod actions;
mod app_state;
mod assets;
mod browser;
mod connection_dialog;
mod dialogs;
mod drag_out;
mod keyring;
mod properties;
mod sidebar;
mod theme;
mod transfers_ui;
mod workspace;

use std::cell::OnceCell;
use std::rc::Rc;
use std::time::Duration;

use bucky_core::paths::AppPaths;
use bucky_core::transfers::Transfers;
use gpui_kit::{AppContext, Bounds, Size, WindowBounds, WindowOptions, px, size};

use crate::app_state::AppState;
use crate::transfers_ui::TransfersModel;
use crate::workspace::Workspace;

/// How long quitting waits for jobs to stop, so that the uploads among them
/// can be aborted on the server.
const QUIT_LIMIT: Duration = Duration::from_secs(3);

fn main() {
    if std::env::args().nth(1).as_deref() == Some("--version") {
        println!("bucky {}", env!("CARGO_PKG_VERSION"));
        return;
    }
    // Without a display GPUI quietly runs headless: no window, no error.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WAYLAND_DISPLAY").is_none() && std::env::var_os("DISPLAY").is_none() {
        eprintln!("bucky: no display found (WAYLAND_DISPLAY and DISPLAY are unset); run it from your desktop session");
        std::process::exit(1);
    }
    let paths = match AppPaths::platform() {
        Ok(paths) => paths,
        Err(error) => {
            eprintln!("bucky: {error}");
            std::process::exit(1);
        }
    };
    // Files opened or dragged out in a previous run are no longer in use.
    for dir in [paths.open_cache_dir(), paths.drag_cache_dir()] {
        let _ = std::fs::remove_dir_all(dir);
    }

    let transfers = Rc::new(OnceCell::new());
    let started = transfers.clone();
    gpui_kit::application().with_assets(assets::BuckyAssets).run(move |cx| {
        gpui_kit::init(cx);
        actions::bind_keys(cx);
        let app = AppState::init(paths, cx);
        let engine = Transfers::new(app.read(cx).config.settings.parallel_transfers);
        TransfersModel::init(engine.clone(), cx);
        let _ = started.set(engine);
        theme::apply(None, cx);

        let options = WindowOptions {
            window_bounds: Some(WindowBounds::Windowed(Bounds::centered(None, size(px(1200.), px(780.)), cx))),
            window_min_size: Some(Size { width: px(720.), height: px(420.) }),
            app_id: Some("dev.almeidx.bucky".to_owned()),
            titlebar: Some(gpui_kit::TitlebarOptions { title: Some("Bucky".into()), ..Default::default() }),
            ..Default::default()
        };
        let opened = gpui_kit::open_window(options, cx, |window, cx| {
            theme::apply(Some(window), cx);
            cx.new(|cx| Workspace::new(window, cx))
        });
        cx.spawn(async move |cx| {
            if let Err(error) = opened.await {
                eprintln!("bucky: could not open a window: {error}");
                cx.update(|cx| cx.quit());
            }
        })
        .detach();
        cx.on_window_closed(|cx, _| {
            if cx.windows().is_empty() {
                cx.quit();
            }
        })
        .detach();
    });
    // The windows are gone by now, however Bucky was quit. `on_app_quit` is no
    // place for this wait: GPUI ends it after 200 ms.
    if let Some(transfers) = transfers.get() {
        transfers.shut_down(QUIT_LIMIT);
    }
}
