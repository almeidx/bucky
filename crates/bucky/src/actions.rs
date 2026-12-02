//! Every command the user can run, and its keyboard shortcut. Toolbar
//! buttons, menus and keys dispatch the same action.

use gpui_kit::{App, KeyBinding, actions};

/// Key context of the file list (and its toolbar), where object commands apply.
pub const FILE_LIST: &str = "FileList";
/// Key context of the filter field.
pub const FILTER: &str = "Filter";

actions!(
    bucky,
    [
        // Window
        NewTab,
        CloseTab,
        NextTab,
        PreviousTab,
        AddConnection,
        ToggleTransfers,
        ToggleSidebar,
        Quit,
        // Navigation
        GoBack,
        GoForward,
        GoUp,
        Refresh,
        FocusFilter,
        FocusList,
        SearchSubfolders,
        // Selection
        SelectAll,
        ClearSelection,
        SelectPrevious,
        SelectNext,
        ExtendPrevious,
        ExtendNext,
        SelectFirst,
        SelectLast,
        PageUp,
        PageDown,
        // Objects
        Open,
        OpenInNewTab,
        Download,
        DownloadTo,
        UploadFiles,
        UploadFolder,
        NewFolder,
        Rename,
        Delete,
        Properties,
        CalculateSize,
        CopyUri,
        CopyLinkHour,
        CopyLinkDay,
        CopyLinkWeek,
    ]
);

pub fn bind_keys(cx: &mut App) {
    let list = Some(FILE_LIST);
    let filter = Some(FILTER);
    cx.bind_keys([
        KeyBinding::new("ctrl-t", NewTab, None),
        KeyBinding::new("ctrl-w", CloseTab, None),
        KeyBinding::new("ctrl-tab", NextTab, None),
        KeyBinding::new("ctrl-pagedown", NextTab, None),
        KeyBinding::new("ctrl-shift-tab", PreviousTab, None),
        KeyBinding::new("ctrl-pageup", PreviousTab, None),
        KeyBinding::new("ctrl-shift-t", ToggleTransfers, None),
        KeyBinding::new("ctrl-b", ToggleSidebar, None),
        KeyBinding::new("ctrl-q", Quit, None),
        KeyBinding::new("ctrl-f", FocusFilter, None),
        KeyBinding::new("f5", Refresh, None),
        KeyBinding::new("ctrl-r", Refresh, None),
        KeyBinding::new("alt-left", GoBack, None),
        KeyBinding::new("alt-right", GoForward, None),
        KeyBinding::new("alt-up", GoUp, None),
        KeyBinding::new("ctrl-u", UploadFiles, None),
        KeyBinding::new("ctrl-shift-n", NewFolder, None),
        // File list
        KeyBinding::new("backspace", GoUp, list),
        KeyBinding::new("enter", Open, list),
        KeyBinding::new("ctrl-enter", OpenInNewTab, list),
        KeyBinding::new("ctrl-a", SelectAll, list),
        KeyBinding::new("escape", ClearSelection, list),
        KeyBinding::new("up", SelectPrevious, list),
        KeyBinding::new("down", SelectNext, list),
        KeyBinding::new("shift-up", ExtendPrevious, list),
        KeyBinding::new("shift-down", ExtendNext, list),
        KeyBinding::new("home", SelectFirst, list),
        KeyBinding::new("end", SelectLast, list),
        KeyBinding::new("pageup", PageUp, list),
        KeyBinding::new("pagedown", PageDown, list),
        KeyBinding::new("f2", Rename, list),
        KeyBinding::new("delete", Delete, list),
        KeyBinding::new("alt-enter", Properties, list),
        KeyBinding::new("ctrl-s", Download, list),
        KeyBinding::new("ctrl-shift-s", DownloadTo, list),
        KeyBinding::new("ctrl-shift-c", CopyUri, list),
        // Filter field. The text input consumes Down itself, so bind it on the input
        // (bound after GPUI Kit's keymap, this wins); Escape falls through to here.
        KeyBinding::new("down", FocusList, Some("Filter > Input")),
        KeyBinding::new("escape", FocusList, filter),
    ]);
}
