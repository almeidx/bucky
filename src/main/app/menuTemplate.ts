import type { MenuItemConstructorOptions } from "electron";
import type { NativeMenuCommand } from "../../shared/types.js";

export type NativeMenuSender = (command: NativeMenuCommand) => void;

type MenuSectionSpec = {
  label: string;
  items: MenuEntrySpec[];
};

type MenuEntrySpec =
  | {
      label: string;
      command: NativeMenuCommand;
      accelerator?: string;
    }
  | {
      role: NonNullable<MenuItemConstructorOptions["role"]>;
    }
  | {
      type: "separator";
    };

const MENU_SECTIONS: MenuSectionSpec[] = [
  {
    label: "Providers",
    items: [
      { label: "New Connection", accelerator: "CmdOrCtrl+N", command: "new-connection" },
      { label: "Edit Active Connection", command: "edit-connection" },
      { label: "Import Connections", command: "import-connections" },
      { type: "separator" },
      { label: "Command Palette", accelerator: "CmdOrCtrl+K", command: "command-palette" },
    ],
  },
  {
    label: "File",
    items: [
      { label: "New Tab", accelerator: "CmdOrCtrl+T", command: "new-tab" },
      { label: "Close Tab", accelerator: "CmdOrCtrl+W", command: "close-tab" },
      { type: "separator" },
      { label: "Download Selection", accelerator: "CmdOrCtrl+D", command: "download" },
      { label: "Upload Files or Folders", accelerator: "CmdOrCtrl+U", command: "upload" },
      { type: "separator" },
      { role: "quit" },
    ],
  },
  {
    label: "Edit",
    items: [
      { role: "undo" },
      { role: "redo" },
      { type: "separator" },
      { role: "cut" },
      { role: "copy" },
      { role: "paste" },
      { type: "separator" },
      { label: "Copy Selected Keys", accelerator: "CmdOrCtrl+C", command: "copy-key" },
      { label: "Copy Selected S3 URIs", accelerator: "CmdOrCtrl+Shift+C", command: "copy-uri" },
      { label: "Select All Loaded Rows", accelerator: "CmdOrCtrl+A", command: "select-all" },
    ],
  },
  {
    label: "View",
    items: [
      { label: "Toggle Inspector", accelerator: "CmdOrCtrl+I", command: "toggle-inspector" },
      { label: "Toggle Transfers", command: "toggle-transfers" },
      { label: "Toggle Diagnostics", command: "toggle-diagnostics" },
      { type: "separator" },
      { role: "reload" },
      { role: "toggleDevTools" },
      { role: "togglefullscreen" },
    ],
  },
  {
    label: "Go",
    items: [
      { label: "Back", accelerator: "Alt+Left", command: "back" },
      { label: "Forward", accelerator: "Alt+Right", command: "forward" },
      { label: "Up", accelerator: "Alt+Up", command: "up" },
      { label: "Focus Path", accelerator: "CmdOrCtrl+L", command: "focus-path" },
      { label: "Refresh", accelerator: "CmdOrCtrl+R", command: "refresh" },
    ],
  },
  {
    label: "Help",
    items: [
      { label: "Command Palette", command: "command-palette" },
      { label: "Diagnostics", command: "toggle-diagnostics" },
      { type: "separator" },
      { role: "about" },
    ],
  },
];

export function createApplicationMenuTemplate(
  sendCommand: NativeMenuSender,
): MenuItemConstructorOptions[] {
  return MENU_SECTIONS.map((section) => ({
    label: section.label,
    submenu: section.items.map((item) => menuEntryToMenuItem(item, sendCommand)),
  }));
}

function menuEntryToMenuItem(
  item: MenuEntrySpec,
  sendCommand: NativeMenuSender,
): MenuItemConstructorOptions {
  if ("command" in item) {
    return {
      label: item.label,
      ...(item.accelerator ? { accelerator: item.accelerator } : {}),
      click: () => sendCommand(item.command),
    };
  }
  if ("role" in item) {
    return { role: item.role };
  }
  return { type: "separator" };
}
