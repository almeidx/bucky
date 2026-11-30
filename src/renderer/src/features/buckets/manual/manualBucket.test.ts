/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type {
	AppState,
	BrowseTabState,
	ConnectionId,
	RendererConnectionMetadata,
	RendererSnapshot,
	TabId,
} from "../../../../../shared/types.js";
import { bucketListStore, setBucketListNotice } from "../../../state/bucketListStore.js";
import type { ConnectionDialogSource } from "../../../state/dialogSources.js";
import type { DialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { openManualBucketDialog, saveManualBucket } from "./manualBucket.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const source: ConnectionDialogSource = { tabId, connectionId };

function manualBucketDialog(bucket: string): Extract<DialogState, { kind: "manual-bucket" }> {
	return {
		kind: "manual-bucket",
		bucket,
		origin: "sidebar",
		source,
	};
}

function connection(overrides: Partial<RendererConnectionMetadata> = {}): RendererConnectionMetadata {
	return {
		id: connectionId,
		displayName: "AWS",
		provider: "aws-s3",
		endpoint: "https://s3.amazonaws.com",
		region: "us-east-1",
		addressing: "virtual",
		maskedAccessKeyId: "AKIA...TEST",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: ["example-backups"],
		bucketRegions: {},
		status: "verified",
		secretStorage: "keyring",
		createdAt: "2026-06-22T00:00:00.000Z",
		updatedAt: "2026-06-22T00:00:00.000Z",
		...overrides,
	};
}

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

function rendererSnapshot(connections: RendererConnectionMetadata[], tab = activeTab()): RendererSnapshot {
	return {
		config: {
			schemaVersion: 1,
			rowSoftCeiling: 1000,
			defaultDownloadDirectory: undefined,
			alwaysAskDownloadDirectory: true,
			verboseLogging: false,
			connections,
		},
		state: {
			schemaVersion: 1,
			activeTabId: tab.id,
			tabs: [tab],
			layout: {
				diagnosticsOpen: false,
				inspectorOpen: true,
				transferDrawerOpen: false,
			},
			recentReports: [],
		},
		capabilities: {
			keyringAvailable: true,
			importAwsReadable: true,
			importRcloneReadable: true,
			desktopIntegration: "electron-shell",
			warnings: [],
		},
		diagnostics: [],
		transfers: [],
	};
}

const staleStatus = "Manual bucket context changed. Open the bucket dialog again to continue.";
const otherConnectionTab = activeTab({ connectionId: "other-connection" as ConnectionId });

function readyPage(): ObjectPageState {
	return {
		rows: [
			{
				id: "object:logs/report.txt",
				type: "object",
				key: "logs/report.txt",
				displayName: "report.txt",
			},
		],
		isTruncated: true,
		loading: false,
		status: "Ready.",
		fullyLoaded: false,
	};
}

function setup(
	options: {
		api?: Partial<BuckyApi>;
		dialog?: DialogState;
		snapshot?: RendererSnapshot;
	} = {},
) {
	const initial = options.snapshot ?? rendererSnapshot([connection()]);
	setRendererSnapshot(initial);
	setDialog(options.dialog ?? { kind: "none" });
	setObjectPage(readyPage());
	// The mock api edits the snapshot it is given, so it gets its own copy.
	const api = installMockApi(structuredClone(initial), options.api);

	return { api, save: saveManualBucket };
}

function visibleBucketNames(): string[] {
	return bucketListStore.state.buckets.map((bucket) => bucket.name);
}

describe("opening the manual bucket dialog", () => {
	it("opens manual bucket dialogs from active connection tabs", () => {
		setup();

		openManualBucketDialog();

		expect(getDialogState()).toEqual({
			kind: "manual-bucket",
			bucket: "",
			origin: "sidebar",
			source,
		});

		openManualBucketDialog("command-palette");

		expect(getDialogState()).toEqual({
			kind: "manual-bucket",
			bucket: "",
			origin: "command-palette",
			source,
		});
	});

	it("does not open without an active connection tab", () => {
		setup({ snapshot: rendererSnapshot([connection()], activeTab({ connectionId: undefined })) });

		openManualBucketDialog();

		expect(getDialogState()).toEqual({ kind: "none" });

		setRendererSnapshot(undefined);
		openManualBucketDialog();

		expect(getDialogState()).toEqual({ kind: "none" });
	});
});

describe("saving a manual bucket", () => {
	it("saves new manual buckets, refreshes visibility, and closes the dialog", async () => {
		const updatedSnapshot = rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]);
		const { api, save } = setup({
			api: { updateConnection: vi.fn<BuckyApi["updateConnection"]>(async () => updatedSnapshot) },
			dialog: manualBucketDialog("s3://logs/archive/"),
		});

		await save();

		expect(api.updateConnection).toHaveBeenCalledWith({
			id: connectionId,
			pinnedBuckets: ["example-backups", "logs"],
		});
		expect(getRendererSnapshot()?.config).toBe(updatedSnapshot.config);
		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(connectionId);
		expect(bucketListStore.state.buckets).toContainEqual({
			name: "logs",
			status: "unverified",
			manuallyPinned: true,
		});
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({ ...readyPage(), status: "Pinned bucket logs for this connection." });
	});

	it.each([
		{ input: " logs ", bucket: "logs" },
		{ input: "S3://reports/archive/2026.csv", bucket: "reports" },
		{ input: "s3://reports%2Darchive/path", bucket: "reports-archive" },
	])("pins $bucket from the input '$input'", async ({ input, bucket }) => {
		const { api, save } = setup({
			dialog: manualBucketDialog(input),
			snapshot: rendererSnapshot([connection({ pinnedBuckets: ["backups"] })]),
		});

		await save();

		expect(api.updateConnection).toHaveBeenCalledExactlyOnceWith({
			id: connectionId,
			pinnedBuckets: ["backups", bucket],
		});
		expect(visibleBucketNames()).toContain(bucket);
	});

	it("skips manual bucket saves outside active manual bucket dialogs", async () => {
		const { api, save } = setup();

		await save(true);

		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it.each(["   ", "logs/archive/", "https://reports/archive", "s3://bad%ZZ/path", "s3://reports%2Farchive/path"])(
		"skips the invalid input '%s' without closing the dialog",
		async (input) => {
			const dialog = manualBucketDialog(input);
			const { api, save } = setup({ dialog });

			await save(true);

			expect(api.updateConnection).not.toHaveBeenCalled();
			expect(api.listBuckets).not.toHaveBeenCalled();
			expect(api.updateTab).not.toHaveBeenCalled();
			expect(getDialogState()).toBe(dialog);
			expect(getObjectPage().status).toBe("Ready.");
		},
	);

	it("closes stale manual bucket dialogs when the source connection disappears", async () => {
		const { api, save } = setup({
			dialog: manualBucketDialog("logs"),
			snapshot: rendererSnapshot([connection({ id: "other-connection" as ConnectionId })]),
		});
		setBucketListNotice({ kind: "error", message: "Previous bucket error." });

		await save(true);

		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(bucketListStore.state.bucketListNotice).toBeUndefined();
	});

	it("refreshes and opens already pinned manual buckets without rewriting config", async () => {
		const { api, save } = setup({
			dialog: manualBucketDialog("s3://logs/archive/"),
			snapshot: rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]),
		});

		await save(true);

		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(connectionId);
		expect(visibleBucketNames()).toContain("logs");
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: "logs", prefix: "" }));
	});

	it("keeps the pending dialog mounted until Save and Open reaches the workspace", async () => {
		const openGate = Promise.withResolvers<AppState>();
		const dialog = manualBucketDialog("logs");
		const snapshot = rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]);
		const { api, save } = setup({
			api: { updateTab: vi.fn<BuckyApi["updateTab"]>(async () => openGate.promise) },
			dialog,
			snapshot,
		});

		const saved = save(true);

		await vi.waitFor(() => expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: "logs" })));
		expect(getDialogState()).toBe(dialog);

		openGate.resolve({
			...snapshot.state,
			tabs: snapshot.state.tabs.map((tab) => ({ ...tab, bucket: "logs", prefix: "" })),
		});
		await saved;

		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("closes stale dialogs before save when source context is no longer active", async () => {
		const { api, save } = setup({
			dialog: manualBucketDialog("logs"),
			snapshot: rendererSnapshot([connection()], otherConnectionTab),
		});
		setBucketListNotice({ kind: "error", message: "Previous bucket error." });

		await save();

		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(bucketListStore.state.bucketListNotice).toBeUndefined();
		expect(getObjectPage()).toEqual({ ...readyPage(), status: staleStatus });
	});

	it("closes stale dialogs after config snapshots switch active tabs", async () => {
		const staleSnapshot = rendererSnapshot(
			[connection({ pinnedBuckets: ["example-backups", "logs"] })],
			otherConnectionTab,
		);
		const { api, save } = setup({
			api: { updateConnection: vi.fn<BuckyApi["updateConnection"]>(async () => staleSnapshot) },
			dialog: manualBucketDialog("logs"),
		});

		await save(true);

		expect(getRendererSnapshot()?.config).toBe(staleSnapshot.config);
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it("closes stale dialogs after visible-bucket refreshes switch active tabs", async () => {
		const pinned = [connection({ pinnedBuckets: ["example-backups", "logs"] })];
		const { api, save } = setup({
			api: {
				listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => {
					setRendererSnapshot(rendererSnapshot(pinned, otherConnectionTab));
					return [{ name: "archive", status: "verified", manuallyPinned: false }];
				}),
			},
			dialog: manualBucketDialog("logs"),
			snapshot: rendererSnapshot(pinned),
		});

		await save(true);

		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(connectionId);
		expect(visibleBucketNames()).toEqual([]);
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it.each([
		{ error: new Error("Config file is read-only."), message: "Config file is read-only." },
		{ error: "boom", message: "boom" },
	])("keeps the save failure '$message' on the manual bucket dialog", async ({ error, message }) => {
		const dialog = manualBucketDialog("logs");
		const { api, save } = setup({
			api: { updateConnection: vi.fn<BuckyApi["updateConnection"]>(() => Promise.reject(error)) },
			dialog,
		});

		await save();

		expect(getDialogState()).toEqual({
			...dialog,
			error: `Manual bucket save failed: ${message}`,
		});
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getObjectPage()).toEqual({ ...readyPage(), status: `Manual bucket save failed: ${message}` });
	});

	it("closes the dialog when the save-and-open navigation fails", async () => {
		const { save } = setup({
			api: {
				updateTab: vi.fn<BuckyApi["updateTab"]>(async () => {
					throw new Error("State store unavailable.");
				}),
			},
			dialog: manualBucketDialog("logs"),
			snapshot: rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]),
		});

		await save(true);

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(
			"Bucket selection failed: State store unavailable. Select the bucket again to retry.",
		);
	});
});
