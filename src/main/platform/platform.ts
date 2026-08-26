import { shell, dialog } from "electron";
import { stat } from "node:fs/promises";
import { dirname } from "node:path";
import type { DesktopIntegrationMode, LocalUploadEntry } from "../../shared/types.js";
import { lstatIfExists } from "../storage/fsErrors.js";
import { commandExists, runCommand } from "./platformCommands.js";
import {
  chooseDirectoryWithPortal,
  chooseSavePathWithPortal,
  fullDesktopPortalAvailable,
} from "./platformPortal.js";
import { openPathWithPortal } from "./platformPortalOpenUri.js";

export async function detectDesktopIntegration(): Promise<DesktopIntegrationMode> {
  if (await fullDesktopPortalAvailable()) {
    return "portal";
  }
  if (await commandExists("xdg-open")) {
    return "xdg-open";
  }
  return "electron-shell";
}

export async function revealPath(path: string): Promise<void> {
  if (await openPathWithPortal(path, { reveal: true })) {
    return;
  }
  if ((await commandExists("xdg-open")) && (await runCommand("xdg-open", [dirname(path)]))) {
    return;
  }
  shell.showItemInFolder(path);
}

export async function openPath(path: string): Promise<void> {
  if (await openPathWithPortal(path, { reveal: false })) {
    return;
  }
  if ((await commandExists("xdg-open")) && (await runCommand("xdg-open", [path]))) {
    return;
  }
  const error = await shell.openPath(path);
  if (error) {
    throw new Error(error);
  }
}

export async function localPathExists(path: string): Promise<boolean> {
  return Boolean(await lstatIfExists(path));
}

export async function chooseDirectory(defaultPath?: string): Promise<string | undefined> {
  const portalResult = await chooseDirectoryWithPortal(defaultPath);
  if (portalResult.status === "selected") {
    return portalResult.path;
  }
  if (portalResult.status === "canceled") {
    return undefined;
  }
  const result = await dialog.showOpenDialog({
    defaultPath,
    properties: ["openDirectory", "createDirectory"],
  });
  return result.canceled ? undefined : result.filePaths[0];
}

export async function chooseSavePath(defaultPath?: string): Promise<string | undefined> {
  const portalResult = await chooseSavePathWithPortal(defaultPath);
  if (portalResult.status === "selected") {
    return portalResult.path;
  }
  if (portalResult.status === "canceled") {
    return undefined;
  }
  const result = await dialog.showSaveDialog({ defaultPath });
  return result.canceled ? undefined : result.filePath;
}

export async function chooseUploadPaths(): Promise<LocalUploadEntry[]> {
  const result = await dialog.showOpenDialog({
    properties: ["openFile", "openDirectory", "multiSelections"],
  });
  if (result.canceled) {
    return [];
  }
  return Promise.all(
    result.filePaths.map(async (path): Promise<LocalUploadEntry> => {
      try {
        return {
          path,
          kind: (await stat(path)).isDirectory() ? "directory" : "file",
        };
      } catch {
        return { path, kind: "file" };
      }
    }),
  );
}
