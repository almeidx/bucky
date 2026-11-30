/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { Mock } from "vitest";
import type {
	AppConfig,
	AppState,
	CapabilityStatus,
	ConnectionId,
	ConnectionMetadata,
	SecretPayload,
	TabId,
	TransferId,
} from "../../shared/types.js";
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
		stat: vi.fn(async (path: unknown) => ({
			isDirectory: () => fsMock.directoryPaths.has(String(path)),
		})) as unknown as typeof actual.stat,
	};
});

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

type Stubs<Name extends string> = Record<Name, Mock>;

interface CoreDelegationFixtures {
	configStore: { snapshot: AppConfig } & Stubs<
		| "findConnection"
		| "removeConnection"
		| "setDefaultDownloadDirectory"
		| "setRowSoftCeiling"
		| "setVerboseLogging"
		| "upsertConnection"
	>;
	connection: ConnectionMetadata;
	connectionId: ConnectionId;
	inputSecret: SecretPayload;
	logger: { diagnostics: unknown[] } & Stubs<"setVerbose">;
	queue: { transfers: unknown[] } & Stubs<
		| "cancelOperation"
		| "cancelTransfer"
		| "retryOperation"
		| "retryTransfer"
		| "startDelete"
		| "startDownload"
		| "startMetadataRewrite"
		| "startRename"
		| "startTagEdit"
		| "startUpload"
	>;
	s3: Stubs<
		| "bucketVersioning"
		| "createObject"
		| "deleteBucket"
		| "directJump"
		| "headObject"
		| "invalidateClientCache"
		| "listBuckets"
		| "listPrefix"
		| "presign"
		| "preview"
		| "rememberBucketRegion"
		| "testConnection"
	>;
	secretStore: Stubs<"deleteSecret" | "saveSecret">;
	state: AppState;
	stateStore: { snapshot: AppState } & Stubs<"closeTab" | "setLayout" | "updateTab">;
	tabId: TabId;
	transferId: TransferId;
}

interface CoreDelegationHarness extends CoreDelegationFixtures {
	/** Invokes a registered handler as the main window would. */
	call: (channel: string, ...args: unknown[]) => Promise<unknown>;
	context: IpcContext;
}

/** Registers the real handlers over stub collaborators and returns both. */
export async function setupCoreDelegationHarness(): Promise<CoreDelegationHarness> {
	const { registerIpc } = await import("./ipc.js");
	const mainWindow = { webContents: Symbol("main-window-web-contents") };
	const fixtures = createCoreDelegationFixtures();
	const { configStore, stateStore, secretStore, s3, queue, logger } = fixtures;
	const context = {
		configStore,
		stateStore,
		secretStore,
		s3,
		queue,
		logger,
		capabilities: vi.fn(async (): Promise<CapabilityStatus> => ({
			keyringAvailable: true,
			importAwsReadable: true,
			importRcloneReadable: true,
			desktopIntegration: "electron-shell",
			warnings: [],
		})),
		refreshCapabilities: vi.fn(async (): Promise<CapabilityStatus> => ({
			keyringAvailable: true,
			importAwsReadable: true,
			importRcloneReadable: true,
			desktopIntegration: "electron-shell",
			warnings: [],
		})),
		broadcast: vi.fn(async () => undefined),
		getMainWindow: () => mainWindow,
	} as unknown as IpcContext;

	registerIpc(context);
	return {
		...fixtures,
		call: async (channel, ...args) => getIpcHandler(channel)({ sender: mainWindow.webContents }, ...args),
		context,
	};
}

function createCoreDelegationFixtures(): CoreDelegationFixtures {
	const connectionId = "conn" as ConnectionId;
	const tabId = "tab" as TabId;
	const transferId = "transfer" as TransferId;
	const connection: ConnectionMetadata = {
		id: connectionId,
		displayName: "Primary",
		provider: "custom",
		endpoint: "https://s3.example.test",
		region: "us-east-1",
		addressing: "path",
		maskedAccessKeyId: "AKIA...TEST",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: [],
		bucketRegions: {},
		status: "verified",
		secretStorage: "plaintext",
		createdAt: "2026-06-06T00:00:00.000Z",
		updatedAt: "2026-06-06T00:00:00.000Z",
	};
	const state: AppState = {
		schemaVersion: 1,
		activeTabId: tabId,
		tabs: [
			{
				id: tabId,
				connectionId,
				bucket: "bucket",
				prefix: "",
				filterText: "",
				selectedKeys: [],
				loaded: false,
			},
		],
		layout: {
			inspectorOpen: true,
			transferDrawerOpen: true,
			diagnosticsOpen: false,
		},
		recentReports: [],
	};
	const configStore = {
		snapshot: {
			schemaVersion: 1,
			connections: [connection],
			rowSoftCeiling: 250_000,
			alwaysAskDownloadDirectory: false,
			verboseLogging: false,
		},
		upsertConnection: vi.fn(async () => connection),
		findConnection: vi.fn(() => connection),
		removeConnection: vi.fn(async () => undefined),
		setDefaultDownloadDirectory: vi.fn(async () => undefined),
		setRowSoftCeiling: vi.fn(async () => undefined),
		setVerboseLogging: vi.fn(async (value: unknown) => Boolean(value)),
	};
	const stateStore = {
		snapshot: state,
		updateTab: vi.fn(async () => state),
		closeTab: vi.fn(async () => state),
		setLayout: vi.fn(async () => state),
	};
	const secretStore = {
		saveSecret: vi.fn(async () => undefined),
		deleteSecret: vi.fn(async () => undefined),
	};
	const s3 = {
		invalidateClientCache: vi.fn(),
		testConnection: vi.fn(async () => ({
			ok: true,
			checkedAt: "2026-06-06T00:00:00.000Z",
			message: "Connected.",
		})),
		listBuckets: vi.fn(async () => []),
		deleteBucket: vi.fn(async () => undefined),
		rememberBucketRegion: vi.fn(async () => undefined),
		bucketVersioning: vi.fn(async () => "Enabled"),
		listPrefix: vi.fn(async () => ({ rows: [] })),
		createObject: vi.fn(async () => ({
			id: "object:notes.txt",
			type: "object",
			key: "notes.txt",
			displayName: "notes.txt",
			size: 0,
		})),
		directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
		headObject: vi.fn(async () => ({ key: "manifest.json" })),
		preview: vi.fn(async () => ({ kind: "text", text: "ok" })),
		presign: vi.fn(async () => ({
			url: "https://signed.example.test",
			expiresInSeconds: 900,
			warnings: [],
		})),
	};
	const queue = {
		transfers: [],
		startDownload: vi.fn(async () => ({ id: "op_download" })),
		startUpload: vi.fn(async () => ({ id: "op_upload" })),
		startDelete: vi.fn(async () => ({ id: "op_delete" })),
		startRename: vi.fn(async () => ({ id: "op_rename" })),
		startTagEdit: vi.fn(async () => ({ id: "op_tag" })),
		startMetadataRewrite: vi.fn(async () => ({ id: "op_metadata" })),
		cancelTransfer: vi.fn(),
		retryTransfer: vi.fn(async () => ({ id: "op_retry" })),
		cancelOperation: vi.fn(),
		retryOperation: vi.fn(async () => ({ id: "op_retry_operation" })),
	};
	const logger = {
		diagnostics: [],
		setVerbose: vi.fn(),
	};
	const inputSecret: SecretPayload = { accessKeyId: "AKIA", secretAccessKey: "secret" };

	seedCoreDelegationExternalMocks(inputSecret);

	return {
		configStore,
		connection,
		connectionId,
		inputSecret,
		logger,
		queue,
		s3,
		secretStore,
		state,
		stateStore,
		tabId,
		transferId,
	};
}

function seedCoreDelegationExternalMocks(inputSecret: SecretPayload): void {
	importersMock.discoverImportCandidates.mockResolvedValueOnce({
		candidates: [{ id: "import-1", source: "aws", profileName: "default", displayName: "AWS" }],
	});
	importersMock.loadImportMaterial.mockResolvedValueOnce({
		candidate: { displayName: "Imported", endpoint: "https://s3.example.test" },
		secret: inputSecret,
	});
	electronMock.dialog.showOpenDialog
		.mockResolvedValueOnce({
			canceled: false,
			filePaths: ["/tmp/downloads"],
		})
		.mockResolvedValueOnce({
			canceled: false,
			filePaths: ["/tmp/downloads-fallback"],
		})
		.mockResolvedValueOnce({
			canceled: false,
			filePaths: ["/tmp/upload-a.txt", "/tmp/upload-folder"],
		});
	electronMock.dialog.showSaveDialog
		.mockResolvedValueOnce({
			canceled: false,
			filePath: "/tmp/downloads/manifest.json",
		})
		.mockResolvedValueOnce({
			canceled: false,
			filePath: "/tmp/downloads-fallback/manifest.json",
		});
}
