import { vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import type { ConnectionImportIpcHost } from "./ipcConnectionImportHandlers.js";

export function createImportConnectionIpcContext(
  options: {
    connections?: unknown[];
    upsertConnectionResult?: unknown;
  } = {},
) {
  const configStore = {
    snapshot: {
      schemaVersion: 1,
      connections: options.connections ?? [],
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
    },
    removeConnection: vi.fn<ConnectionImportIpcHost["configStore"]["removeConnection"]>(
      async () => undefined,
    ),
    upsertConnection: vi.fn<() => Promise<unknown>>(async () => options.upsertConnectionResult),
  };
  const secretStore = { saveSecret: vi.fn<() => Promise<void>>(async () => undefined) };
  const context = {
    configStore,
    stateStore: {
      snapshot: {
        schemaVersion: 1,
        tabs: [],
        layout: {
          inspectorOpen: true,
          transferDrawerOpen: true,
          diagnosticsOpen: false,
        },
        recentReports: [],
      },
    },
    secretStore,
    s3: {
      invalidateClientCache: vi.fn<ConnectionImportIpcHost["s3"]["invalidateClientCache"]>(),
    },
    queue: { transfers: [] },
    logger: { diagnostics: [] },
    capabilities: vi.fn<
      () => Promise<{
        keyringAvailable: boolean;
        importAwsReadable: boolean;
        importRcloneReadable: boolean;
        desktopIntegration: "electron-shell";
        warnings: unknown[];
      }>
    >(async () => ({
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    })),
    broadcast: vi.fn<() => Promise<void>>(async () => undefined),
  } as unknown as IpcContext;
  return { context, configStore, secretStore };
}
