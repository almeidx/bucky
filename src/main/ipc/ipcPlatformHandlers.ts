import { ipcMain } from "electron";
import {
  chooseDirectory,
  chooseSavePath,
  chooseUploadPaths,
  localPathExists,
  openPath,
  revealPath,
} from "../platform/platform.js";

export function registerPlatformIpc(): void {
  ipcMain.handle("platform:choose-directory", async (_event, defaultPath?: string) =>
    chooseDirectory(normalizeOptionalLocalPath(defaultPath)),
  );
  ipcMain.handle("platform:choose-save-path", async (_event, defaultPath?: string) =>
    chooseSavePath(normalizeOptionalLocalPath(defaultPath)),
  );
  ipcMain.handle("platform:choose-upload-paths", async () => chooseUploadPaths());
  ipcMain.handle("platform:path-exists", async (_event, path: unknown) =>
    localPathExists(normalizeRequiredLocalPath(path)),
  );
  ipcMain.handle("platform:reveal", async (_event, path: unknown) =>
    revealPath(normalizeRequiredLocalPath(path)),
  );
  ipcMain.handle("platform:open", async (_event, path: unknown) =>
    openPath(normalizeRequiredLocalPath(path)),
  );
}

const INVALID_LOCAL_PATH_ERROR = "Local path must be a non-empty string.";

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
