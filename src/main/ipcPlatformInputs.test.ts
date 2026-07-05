/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import { electronMock, getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC platform input registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  const call = async (channel: string, ...args: unknown[]) => getIpcHandler(channel)({}, ...args);

  it("normalizes platform IPC path inputs before platform helpers run", async () => {
    const { registerIpc } = await import("./ipc.js");
    const context = {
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
      configStore: {
        snapshot: {
          schemaVersion: 1,
          connections: [],
          rowSoftCeiling: 250_000,
          alwaysAskDownloadDirectory: false,
          verboseLogging: false,
        },
      },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
    } as unknown as IpcContext;
    electronMock.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/downloads"],
    });
    electronMock.dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: "/tmp/downloads/report.txt",
    });

    registerIpc(context);

    await expect(call("platform:choose-directory", 42)).resolves.toBe("/tmp/downloads");
    await expect(call("platform:choose-save-path", " ")).resolves.toBe("/tmp/downloads/report.txt");
    expect(electronMock.dialog.showOpenDialog).toHaveBeenCalledWith({
      defaultPath: undefined,
      properties: ["openDirectory", "createDirectory"],
    });
    expect(electronMock.dialog.showSaveDialog).toHaveBeenCalledWith({ defaultPath: undefined });

    await expect(call("platform:path-exists", 123)).rejects.toThrow(
      "Local path must be a non-empty string",
    );
    await expect(call("platform:reveal", "")).rejects.toThrow(
      "Local path must be a non-empty string",
    );
    await expect(call("platform:open", {})).rejects.toThrow(
      "Local path must be a non-empty string",
    );
    expect(electronMock.shell.showItemInFolder).not.toHaveBeenCalled();
    expect(electronMock.shell.openPath).not.toHaveBeenCalled();
  });
});
