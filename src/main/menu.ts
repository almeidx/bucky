import { Menu, type BrowserWindow, type MenuItemConstructorOptions } from "electron";
import type { NativeMenuCommand } from "../shared/types.js";

export type NativeMenuSender = (command: NativeMenuCommand) => void;

export function createApplicationMenuTemplate(
  sendCommand: NativeMenuSender,
): MenuItemConstructorOptions[] {
  return [
    {
      label: "Providers",
      submenu: [
        {
          label: "New Connection",
          accelerator: "CmdOrCtrl+N",
          click: () => sendCommand("new-connection"),
        },
        {
          label: "Edit Active Connection",
          click: () => sendCommand("edit-connection"),
        },
        {
          label: "Import Connections",
          click: () => sendCommand("import-connections"),
        },
        { type: "separator" },
        {
          label: "Command Palette",
          accelerator: "CmdOrCtrl+K",
          click: () => sendCommand("command-palette"),
        },
      ],
    },
    {
      label: "File",
      submenu: [
        {
          label: "New Tab",
          accelerator: "CmdOrCtrl+T",
          click: () => sendCommand("new-tab"),
        },
        {
          label: "Close Tab",
          accelerator: "CmdOrCtrl+W",
          click: () => sendCommand("close-tab"),
        },
        { type: "separator" },
        {
          label: "Download Selection",
          accelerator: "CmdOrCtrl+D",
          click: () => sendCommand("download"),
        },
        {
          label: "Upload Files or Folders",
          accelerator: "CmdOrCtrl+U",
          click: () => sendCommand("upload"),
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { type: "separator" },
        {
          label: "Copy Selected Keys",
          accelerator: "CmdOrCtrl+C",
          click: () => sendCommand("copy-key"),
        },
        {
          label: "Copy Selected S3 URIs",
          accelerator: "CmdOrCtrl+Shift+C",
          click: () => sendCommand("copy-uri"),
        },
        {
          label: "Select All Loaded Rows",
          accelerator: "CmdOrCtrl+A",
          click: () => sendCommand("select-all"),
        },
      ],
    },
    {
      label: "View",
      submenu: [
        {
          label: "Toggle Inspector",
          accelerator: "CmdOrCtrl+I",
          click: () => sendCommand("toggle-inspector"),
        },
        {
          label: "Toggle Transfers",
          click: () => sendCommand("toggle-transfers"),
        },
        {
          label: "Toggle Diagnostics",
          click: () => sendCommand("toggle-diagnostics"),
        },
        { type: "separator" },
        { role: "reload" },
        { role: "toggleDevTools" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Go",
      submenu: [
        {
          label: "Back",
          accelerator: "Alt+Left",
          click: () => sendCommand("back"),
        },
        {
          label: "Forward",
          accelerator: "Alt+Right",
          click: () => sendCommand("forward"),
        },
        {
          label: "Up",
          accelerator: "Alt+Up",
          click: () => sendCommand("up"),
        },
        {
          label: "Focus Path",
          accelerator: "CmdOrCtrl+L",
          click: () => sendCommand("focus-path"),
        },
        {
          label: "Refresh",
          accelerator: "CmdOrCtrl+R",
          click: () => sendCommand("refresh"),
        },
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "Command Palette",
          click: () => sendCommand("command-palette"),
        },
        {
          label: "Diagnostics",
          click: () => sendCommand("toggle-diagnostics"),
        },
        { type: "separator" },
        { role: "about" },
      ],
    },
  ];
}

export function installApplicationMenu(getMainWindow: () => BrowserWindow | undefined): void {
  const sendCommand = (command: NativeMenuCommand): void => {
    getMainWindow()?.webContents.send("menu:command", command);
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(createApplicationMenuTemplate(sendCommand)));
}
