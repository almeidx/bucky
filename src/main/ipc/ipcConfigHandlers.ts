import { ipcMain } from "electron";
import type { RendererSnapshot } from "../../shared/types.js";

export interface ConfigIpcHost {
  configStore: {
    setDefaultDownloadDirectory(directory: string | undefined, alwaysAsk: boolean): Promise<void>;
    setRowSoftCeiling(ceiling: number): Promise<void>;
    setVerboseLogging(verbose: boolean): Promise<boolean>;
  };
  logger: {
    setVerbose(value: boolean): void;
  };
  broadcast(): Promise<void>;
  snapshot(): Promise<RendererSnapshot>;
}

export function registerConfigIpc(host: ConfigIpcHost): void {
  ipcMain.handle(
    "config:set-download-preferences",
    async (_event, directory: unknown, alwaysAsk: unknown) => {
      await host.configStore.setDefaultDownloadDirectory(
        normalizeOptionalDownloadDirectory(directory),
        normalizeRequiredBoolean(alwaysAsk, "Download always-ask preference"),
      );
      await host.broadcast();
      return host.snapshot();
    },
  );
  ipcMain.handle("config:set-row-soft-ceiling", async (_event, ceiling: unknown) => {
    await host.configStore.setRowSoftCeiling(normalizeRowSoftCeiling(ceiling));
    await host.broadcast();
    return host.snapshot();
  });
  ipcMain.handle("config:set-verbose-logging", async (_event, verbose: unknown) => {
    const enabled = await host.configStore.setVerboseLogging(
      normalizeRequiredBoolean(verbose, "Verbose logging preference"),
    );
    host.logger.setVerbose(enabled);
    await host.broadcast();
    return host.snapshot();
  });
}

const INVALID_DOWNLOAD_DIRECTORY_ERROR = "Download directory must be a string.";
const INVALID_ROW_SOFT_CEILING_ERROR = "Row soft ceiling must be a positive finite number.";

function normalizeOptionalDownloadDirectory(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(INVALID_DOWNLOAD_DIRECTORY_ERROR);
  }
  return value.trim() ? value : undefined;
}

function normalizeRowSoftCeiling(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(INVALID_ROW_SOFT_CEILING_ERROR);
  }
  return Math.floor(value);
}

function normalizeRequiredBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}
