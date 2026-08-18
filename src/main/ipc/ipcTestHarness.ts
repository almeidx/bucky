/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { Mock } from "vitest";

type IpcHandler = (event: unknown, ...args: unknown[]) => unknown;
type MockFn<T extends (...args: never[]) => unknown> = Mock<T>;

type ElectronMock = {
  clipboard: {
    writeText: MockFn<(text: string) => void>;
  };
  dialog: {
    showOpenDialog: MockFn<(...args: unknown[]) => unknown>;
    showSaveDialog: MockFn<(...args: unknown[]) => unknown>;
  };
  handlers: Map<string, IpcHandler>;
  ipcMain: {
    handle: MockFn<(channel: string, handler: IpcHandler) => void>;
  };
  shell: {
    openPath: MockFn<(path: string) => unknown>;
    showItemInFolder: MockFn<(path: string) => void>;
  };
};

type ImportersMock = {
  discoverImportCandidates: MockFn<() => unknown>;
  loadImportMaterial: MockFn<(...args: unknown[]) => unknown>;
};

export const electronMock: ElectronMock = {
  handlers: new Map<string, IpcHandler>(),
  clipboard: {
    writeText: vi.fn(),
  },
  ipcMain: {
    handle: vi.fn((channel: string, handler: IpcHandler) => {
      electronMock.handlers.set(channel, handler);
    }),
  },
  shell: {
    showItemInFolder: vi.fn(),
    openPath: vi.fn(),
  },
  dialog: {
    showOpenDialog: vi.fn(),
    showSaveDialog: vi.fn(),
  },
};

export const importersMock: ImportersMock = {
  discoverImportCandidates: vi.fn(),
  loadImportMaterial: vi.fn(),
};

const fsMock = {
  directoryPaths: new Set(["/tmp/upload-folder"]),
};

vi.doMock("electron", () => ({
  clipboard: electronMock.clipboard,
  dialog: electronMock.dialog,
  ipcMain: electronMock.ipcMain,
  shell: electronMock.shell,
}));

vi.doMock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    lstat: vi.fn(async (path: unknown) => ({
      isDirectory: () => fsMock.directoryPaths.has(String(path)),
    })) as unknown as typeof actual.lstat,
  };
});

vi.doMock("../importers/importers.js", () => ({
  discoverImportCandidates: importersMock.discoverImportCandidates,
  loadImportMaterial: importersMock.loadImportMaterial,
}));

export function resetIpcTestHarnessMocks(): void {
  electronMock.handlers.clear();
  electronMock.clipboard.writeText.mockReset();
  electronMock.ipcMain.handle.mockClear();
  electronMock.dialog.showOpenDialog.mockReset();
  electronMock.dialog.showSaveDialog.mockReset();
  electronMock.shell.openPath.mockReset();
  electronMock.shell.showItemInFolder.mockReset();
  importersMock.discoverImportCandidates.mockReset();
  importersMock.loadImportMaterial.mockReset();
}

export function getIpcHandler(channel: string): IpcHandler {
  const handler = electronMock.handlers.get(channel);
  if (!handler) {
    throw new Error(`IPC handler was not registered for ${channel}.`);
  }
  return handler;
}
