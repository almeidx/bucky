import { ipcMain } from "electron";
import {
  chooseDirectory,
  chooseSavePath,
  chooseUploadPaths,
  localPathExists,
  openPath,
  revealPath,
} from "../platform/platform.js";

export interface PlatformIpcSenderHost {
  getMainWindow(): { webContents: unknown } | undefined;
}

const INVALID_LOCAL_PATH_ERROR = "Local path must be a non-empty string.";
const UNTRUSTED_SENDER_ERROR = "Platform requests are only accepted from the main window.";

export function registerPlatformIpc(host: PlatformIpcSenderHost): void {
  // These handlers hand a path to the desktop portal, xdg-open or a native
  // dialog, so they answer only the one window this app creates. Every other
  // route into a second webContents is already closed (window.open is denied,
  // will-navigate is blocked, no webviews or frames), which is exactly why the
  // check should be cheap to keep true.
  function assertMainWindow(event: { sender: unknown }): void {
    if (event.sender !== host.getMainWindow()?.webContents) {
      throw new Error(UNTRUSTED_SENDER_ERROR);
    }
  }

  ipcMain.handle("platform:choose-directory", async (event, defaultPath?: unknown) => {
    assertMainWindow(event);
    return chooseDirectory(normalizeOptionalLocalPath(defaultPath));
  });
  ipcMain.handle("platform:choose-save-path", async (event, defaultPath?: unknown) => {
    assertMainWindow(event);
    return chooseSavePath(normalizeOptionalLocalPath(defaultPath));
  });
  ipcMain.handle("platform:choose-upload-paths", async (event) => {
    assertMainWindow(event);
    return chooseUploadPaths();
  });
  ipcMain.handle("platform:path-exists", async (event, path: unknown) => {
    assertMainWindow(event);
    return localPathExists(normalizeRequiredLocalPath(path));
  });
  ipcMain.handle("platform:reveal", async (event, path: unknown) => {
    assertMainWindow(event);
    return revealPath(normalizeRequiredLocalPath(path));
  });
  ipcMain.handle("platform:open", async (event, path: unknown) => {
    assertMainWindow(event);
    return openPath(normalizeRequiredLocalPath(path));
  });
}

function normalizeOptionalLocalPath(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    return undefined;
  }
  return value.trim() ? value : undefined;
}

function normalizeRequiredLocalPath(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(INVALID_LOCAL_PATH_ERROR);
  }
  return value;
}
