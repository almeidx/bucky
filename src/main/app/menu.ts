import { ipcMain, Menu, type BrowserWindow, type IpcMainEvent } from "electron";
import type { NativeMenuCommand, NativeMenuState } from "../../shared/types.js";
import { createApplicationMenuTemplate, type NativeMenuSender } from "./menuTemplate.js";
import { INITIAL_NATIVE_MENU_STATE, parseNativeMenuState } from "./nativeMenuState.js";

export { createApplicationMenuTemplate, type NativeMenuSender };

export interface ApplicationMenuController {
  reset(): void;
  dispose(): void;
}

export function installApplicationMenu(
  getMainWindow: () => BrowserWindow | undefined,
): ApplicationMenuController {
  const sendCommand = (command: NativeMenuCommand): void => {
    getMainWindow()?.webContents.send("menu:command", command);
  };
  let stateKey = "";
  let disposed = false;

  function render(state: NativeMenuState): void {
    if (disposed) {
      return;
    }
    const nextStateKey = JSON.stringify(state);
    if (stateKey === nextStateKey) {
      return;
    }
    stateKey = nextStateKey;
    Menu.setApplicationMenu(
      Menu.buildFromTemplate(createApplicationMenuTemplate(sendCommand, state)),
    );
  }

  function handleState(event: IpcMainEvent, value: unknown): void {
    if (event.sender !== getMainWindow()?.webContents) {
      return;
    }
    const state = parseNativeMenuState(value);
    if (state) {
      render(state);
    }
  }

  ipcMain.on("menu:state", handleState);
  render(INITIAL_NATIVE_MENU_STATE);
  return {
    reset: () => render(INITIAL_NATIVE_MENU_STATE),
    dispose: () => {
      if (disposed) {
        return;
      }
      disposed = true;
      ipcMain.off("menu:state", handleState);
    },
  };
}
