import { Menu, type BrowserWindow } from "electron";
import type { NativeMenuCommand } from "../../shared/types.js";
import { createApplicationMenuTemplate, type NativeMenuSender } from "./menuTemplate.js";

export { createApplicationMenuTemplate, type NativeMenuSender };

export function installApplicationMenu(getMainWindow: () => BrowserWindow | undefined): void {
  const sendCommand = (command: NativeMenuCommand): void => {
    getMainWindow()?.webContents.send("menu:command", command);
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(createApplicationMenuTemplate(sendCommand)));
}
