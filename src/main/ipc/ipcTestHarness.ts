/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { Mock } from "vitest";
import type { AppState, CapabilityStatus, TabId } from "../../shared/types.js";
import type { IpcContext } from "./ipcContext.js";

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

vi.doMock("electron", () => ({
	clipboard: electronMock.clipboard,
	dialog: electronMock.dialog,
	ipcMain: electronMock.ipcMain,
	shell: electronMock.shell,
}));

vi.doMock("../importers/importers.js", async (importOriginal) => ({
	...(await importOriginal<typeof import("../importers/importers.js")>()),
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

interface IpcHarness {
	/** Invokes a registered handler as the main window would. */
	call: (channel: string, ...args: unknown[]) => Promise<unknown>;
	context: IpcContext;
}

const availableCapabilities: CapabilityStatus = {
	keyringAvailable: true,
	importAwsReadable: true,
	importRcloneReadable: true,
	desktopIntegration: "electron-shell",
	warnings: [],
};

/** Registers the real handlers over an otherwise empty app and returns the context they act on. */
export async function setupIpcHarness(): Promise<IpcHarness> {
	const { registerIpc } = await import("./ipc.js");
	const mainWindow = { webContents: Symbol("main-window-web-contents") };
	const state: AppState = {
		schemaVersion: 1,
		activeTabId: "tab" as TabId,
		tabs: [],
		layout: { inspectorOpen: true, transferDrawerOpen: true, diagnosticsOpen: false },
		recentReports: [],
	};
	const context = {
		configStore: {},
		stateStore: { snapshot: state },
		secretStore: {},
		s3: {},
		queue: { transfers: [], reports: [] },
		logger: { diagnostics: [] },
		capabilities: vi.fn(async () => availableCapabilities),
		refreshCapabilities: vi.fn(async () => availableCapabilities),
		broadcast: vi.fn(async () => undefined),
		getMainWindow: () => mainWindow,
	} as unknown as IpcContext;

	registerIpc(context);
	return {
		call: async (channel, ...args) => getIpcHandler(channel)({ sender: mainWindow.webContents }, ...args),
		context,
	};
}
