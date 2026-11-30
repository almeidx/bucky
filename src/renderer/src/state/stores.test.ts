/* @vitest-environment happy-dom */
import { act, render, renderHook, screen } from "@testing-library/react";
import { createElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type {
	BucketSummary,
	ConnectionId,
	HeadObjectDetails,
	ObjectRow,
	OperationId,
	OperationReport,
	PreviewResult,
	TabId,
	TransferId,
	TransferItem,
} from "../../../shared/types.js";
import { bucketMenu, objectMenu } from "../components/menus/contextMenuTestFixtures.js";
import { makeConnection, makeSnapshot, makeTab } from "../test/connectionSnapshotTestFixtures.js";
import {
	appUiStore,
	setDraggingUpload,
	setOpeningBucket,
	setStartupError,
	setSwitchingConnectionId,
	setTestingConnectionId,
} from "./appUiStore.js";
import { bucketListStore, resetBucketList, setBucketListNotice, setBuckets } from "./bucketListStore.js";
import {
	closeCommandPalette,
	commandPaletteStore,
	completeCommandPaletteAction,
	openCommandPalette,
	setCommandPaletteQuery,
} from "./commandPaletteStore.js";
import {
	closeBucketContextMenu,
	closeBucketContextMenuForTrigger,
	closeContextMenu,
	closeContextMenus,
	contextMenuStore,
	showBucketContextMenu,
	showContextMenu,
} from "./contextMenuStore.js";
import {
	closeDialogIfSourceInactive,
	closeStaleDialog,
	dialogStore,
	INITIAL_DIALOG_STATE,
	resetDialog,
	setDialog,
} from "./dialogStore.js";
import { clearFilterDraft, filterDraftStore, setFilterDraft, useFilterDraftValue } from "./filterDraftStore.js";
import { objectDetailsStore, resetObjectDetails, setInspector, setPreview } from "./objectDetailsStore.js";
import {
	objectListFocusStore,
	resetObjectListFocus,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "./objectListFocusStore.js";
import {
	INITIAL_OBJECT_PAGE_STATE,
	objectPageStore,
	resetObjectPage,
	setObjectPage,
	useObjectPageStatus,
} from "./objectPageStore.js";
import {
	INITIAL_RENDERER_SNAPSHOT_STATE,
	rendererSnapshotStore,
	resetRendererSnapshot,
	setRendererSnapshot,
	useRendererActiveConnection,
	useRendererActiveTab,
	useRendererActiveTabId,
	useRendererCapabilityWarnings,
	useRendererConnections,
	useRendererFirstRun,
	useRendererImportAvailable,
	useRendererInspectorOpen,
	useRendererLayout,
	useRendererRowSoftCeiling,
	useRendererTransferDrawerOpen,
} from "./rendererSnapshotStore.js";
import {
	requestLifecycleStore,
	resetRequestLifecycle,
	setLoadAllRequest,
	setObjectDetailsRequest,
	setPageListRequest,
	setPreviewRequest,
	usePreviewPending,
} from "./requestLifecycleStore.js";
import { cycleThemeMode, themeModeFromValue, themeModeLabel, themeModeStore } from "./themeModeStore.js";
import {
	dismissWarning,
	resetTransferActivity,
	setReports,
	setTransfers,
	transferActivityStore,
} from "./transferActivityStore.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const secondTabId = "tab-2" as TabId;

const bucketSummary: BucketSummary = {
	manuallyPinned: false,
	name: "example-backups",
	status: "verified",
};

const inspector: HeadObjectDetails = {
	bucket: "example-backups",
	escapedKey: "manifest.json",
	key: "manifest.json",
	metadata: { owner: "ops" },
	s3Uri: "s3://example-backups/manifest.json",
};

const preview: PreviewResult = {
	bytesFetched: 12,
	kind: "text",
	text: '{"ok":true}',
	title: "manifest.json",
};

const objectRow: ObjectRow = {
	displayName: "alpha.txt",
	id: "object:alpha.txt",
	key: "alpha.txt",
	type: "object",
};

const transfer: TransferItem = {
	bytesDone: 0,
	bucket: "example-backups",
	connectionId,
	attempts: 0,
	id: "transfer-1" as TransferId,
	key: "object.txt",
	kind: "download",
	message: "Queued",
	operationId: "operation-1" as OperationId,
	status: "queued",
};

const report: OperationReport = {
	canceled: 0,
	createdAt: "2026-06-19T00:00:00.000Z",
	details: [],
	failed: 0,
	id: "report-1" as OperationId,
	itemCount: 1,
	kind: "download",
	status: "succeeded",
	succeeded: 1,
	summary: "Downloaded object.txt",
	updatedAt: "2026-06-19T00:00:00.000Z",
};

const snapshotConnection = makeConnection();
const snapshotTab = makeTab(snapshotConnection.id);
const snapshot = makeSnapshot(snapshotConnection, snapshotTab);

function seedAppUi(): void {
	setStartupError("Snapshot IPC failed.");
	setTestingConnectionId(connectionId);
	setSwitchingConnectionId(connectionId);
	setOpeningBucket({ bucket: "logs", connectionId, tabId });
	setDraggingUpload(true);
}

function seedBucketList(): void {
	setBuckets([bucketSummary]);
	setBucketListNotice({ kind: "loading", message: "Loading buckets." });
}

function seedDialog(): void {
	setDialog({
		ceiling: 1_000,
		kind: "row-ceiling",
		loadedCount: 1_000,
		nextCeiling: 2_000,
	});
}

function seedObjectDetails(): void {
	setInspector(inspector);
	setPreview(preview);
}

function seedObjectListFocus(): void {
	setFocusedRowId("object:alpha");
	setSelectionAnchorRowId("object:alpha");
}

function seedObjectPage(): void {
	setObjectPage({
		rows: [objectRow],
		continuationToken: "next-page",
		fullyLoaded: false,
		isTruncated: true,
		loading: false,
		status: "Loaded prefix.",
	});
}

function seedRequestLifecycle(): void {
	setLoadAllRequest({ canceling: false, loadedCount: 4, requestId: "load-all-1" });
	setObjectDetailsRequest({
		bucket: "example-backups",
		connectionId,
		key: "manifest.json",
		requestId: 1,
		status: "loading",
	});
	setPageListRequest({ canceling: false, kind: "prefetch", requestId: "page-list-1" });
	setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });
}

const noOpUpdateCases = [
	{
		name: "appUiStore",
		readState: () => appUiStore.state as unknown,
		seed: seedAppUi,
		noOp: () => {
			setStartupError((current) => current);
			setTestingConnectionId((current) => current);
			setSwitchingConnectionId((current) => current);
			setOpeningBucket((current) => current);
			setDraggingUpload((current) => current);
		},
	},
	{
		name: "bucketListStore",
		readState: () => bucketListStore.state as unknown,
		seed: seedBucketList,
		noOp: () => {
			setBuckets((current) => current);
			setBucketListNotice((current) => current);
		},
	},
	{
		name: "dialogStore",
		readState: () => dialogStore.state as unknown,
		seed: seedDialog,
		noOp: () => {
			setDialog((current) => current);
		},
	},
	{
		name: "objectDetailsStore",
		readState: () => objectDetailsStore.state as unknown,
		seed: seedObjectDetails,
		noOp: () => {
			setInspector((current) => current);
			setPreview((current) => current);
		},
	},
	{
		name: "objectListFocusStore",
		readState: () => objectListFocusStore.state as unknown,
		seed: seedObjectListFocus,
		noOp: () => {
			setFocusedRowId((current) => current);
			setSelectionAnchorRowId((current) => current);
		},
	},
	{
		name: "objectPageStore",
		readState: () => objectPageStore.state as unknown,
		seed: seedObjectPage,
		noOp: () => {
			setObjectPage((current) => current);
		},
	},
	{
		name: "rendererSnapshotStore",
		readState: () => rendererSnapshotStore.state as unknown,
		seed: () => {
			setRendererSnapshot(snapshot);
		},
		noOp: () => {
			setRendererSnapshot((current) => current);
		},
	},
	{
		name: "requestLifecycleStore",
		readState: () => requestLifecycleStore.state as unknown,
		seed: seedRequestLifecycle,
		noOp: () => {
			setLoadAllRequest((current) => current);
			setObjectDetailsRequest((current) => current);
			setPageListRequest((current) => current);
			setPreviewRequest((current) => current);
		},
	},
];

describe("renderer state stores", () => {
	it.each(noOpUpdateCases)(
		"$name preserves the current state object for no-op functional updates",
		({ noOp, readState, seed }) => {
			seed();
			const previous = readState();

			noOp();

			expect(readState()).toBe(previous);
		},
	);

	it("updates and resets app UI state", () => {
		seedAppUi();

		expect(appUiStore.state).toEqual({
			draggingUpload: true,
			openingBucket: { bucket: "logs", connectionId, tabId },
			startupError: "Snapshot IPC failed.",
			switchingConnectionId: connectionId,
			testingConnectionId: connectionId,
		});

		setStartupError(undefined);
		setTestingConnectionId(undefined);
		setSwitchingConnectionId(undefined);
		setOpeningBucket(undefined);
		setDraggingUpload(false);

		expect(appUiStore.state).toEqual({ draggingUpload: false });
	});

	it("updates and resets bucket list state", () => {
		seedBucketList();

		expect(bucketListStore.state).toEqual({
			bucketListNotice: { kind: "loading", message: "Loading buckets." },
			buckets: [bucketSummary],
		});

		setBuckets((current) => [...current, { manuallyPinned: true, name: "manual-archive", status: "unverified" }]);
		setBucketListNotice({
			kind: "error",
			message: "ListBuckets denied.",
			title: "Bucket refresh failed",
		});

		expect(bucketListStore.state.buckets.map((item) => item.name)).toEqual(["example-backups", "manual-archive"]);
		expect(bucketListStore.state.bucketListNotice?.title).toBe("Bucket refresh failed");

		resetBucketList();

		expect(bucketListStore.state).toEqual({ buckets: [] });
	});

	it("updates and resets dialog state", () => {
		seedDialog();

		expect(dialogStore.state).toEqual({
			ceiling: 1_000,
			kind: "row-ceiling",
			loadedCount: 1_000,
			nextCeiling: 2_000,
		});

		setDialog((current) => (current.kind === "row-ceiling" ? { ...current, nextCeiling: 3_000 } : current));

		expect(dialogStore.state).toMatchObject({
			kind: "row-ceiling",
			nextCeiling: 3_000,
		});

		resetDialog();

		expect(dialogStore.state).toEqual(INITIAL_DIALOG_STATE);
	});

	it("closes a stale dialog only when it is still the submitted one, and reports why either way", () => {
		seedDialog();

		closeStaleDialog((current) => current.kind === "download", "Selection changed.");

		expect(dialogStore.state.kind).toBe("row-ceiling");
		expect(objectPageStore.state.status).toBe("Selection changed.");

		closeStaleDialog((current) => current.kind === "row-ceiling", "Row limit changed.");

		expect(dialogStore.state).toEqual(INITIAL_DIALOG_STATE);
		expect(objectPageStore.state.status).toBe("Row limit changed.");
	});

	it("treats a dialog as stale once the active tab has left its source", () => {
		const connection = makeConnection();
		const tab = makeTab(connection.id);
		const source = { tabId: tab.id, connectionId: connection.id, bucket: "demo-bucket", prefix: "" };
		setRendererSnapshot(makeSnapshot(connection, tab));
		setObjectPage((current) => ({ ...current, status: "Ready." }));
		seedDialog();

		expect(closeDialogIfSourceInactive(source, () => true, "Selection changed.")).toBe(false);
		expect(dialogStore.state.kind).toBe("row-ceiling");
		expect(objectPageStore.state.status).toBe("Ready.");

		expect(closeDialogIfSourceInactive({ ...source, prefix: "logs/" }, () => true, "Selection changed.")).toBe(true);
		expect(dialogStore.state).toEqual(INITIAL_DIALOG_STATE);
		expect(objectPageStore.state.status).toBe("Selection changed.");
	});

	it("updates and resets object detail state", () => {
		seedObjectDetails();

		expect(objectDetailsStore.state).toEqual({ inspector, preview });

		setInspector((current) => current && { ...current, key: "renamed.json" });
		setPreview((current) => current && { ...current, title: "renamed.json" });

		expect(objectDetailsStore.state.inspector?.key).toBe("renamed.json");
		expect(objectDetailsStore.state.preview?.title).toBe("renamed.json");

		resetObjectDetails();

		expect(objectDetailsStore.state).toEqual({});
	});

	it("updates and resets object-list focus state", () => {
		seedObjectListFocus();

		expect(objectListFocusStore.state).toEqual({
			focusedRowId: "object:alpha",
			navigationRowId: "object:alpha",
			selectionAnchorRowId: "object:alpha",
		});

		setFocusedRowId((current) => (current === "object:alpha" ? "object:beta" : current));
		setSelectionAnchorRowId((current) => (current === "object:alpha" ? "object:beta" : current));

		expect(objectListFocusStore.state).toEqual({
			focusedRowId: "object:beta",
			navigationRowId: "object:beta",
			selectionAnchorRowId: "object:beta",
		});

		resetObjectListFocus();

		expect(objectListFocusStore.state).toEqual({});
	});

	it("updates and resets object page state", () => {
		seedObjectPage();

		expect(objectPageStore.state).toEqual({
			rows: [objectRow],
			continuationToken: "next-page",
			fullyLoaded: false,
			isTruncated: true,
			loading: false,
			status: "Loaded prefix.",
		});

		setObjectPage((current) => ({
			...current,
			loading: true,
			status: "Loading next page.",
		}));

		expect(objectPageStore.state).toMatchObject({
			loading: true,
			status: "Loading next page.",
		});

		resetObjectPage();

		expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);
	});

	it("updates and resets request lifecycle state", () => {
		seedRequestLifecycle();

		expect(requestLifecycleStore.state).toEqual({
			loadAllRequest: { canceling: false, loadedCount: 4, requestId: "load-all-1" },
			objectDetailsRequest: {
				bucket: "example-backups",
				connectionId: "connection-1",
				key: "manifest.json",
				requestId: 1,
				status: "loading",
			},
			pageListRequest: { canceling: false, kind: "prefetch", requestId: "page-list-1" },
			previewRequest: { canceling: false, key: "logs/app.log", requestId: "preview-1" },
		});

		resetRequestLifecycle();

		expect(requestLifecycleStore.state).toEqual({});
	});

	it("updates and resets the renderer snapshot", () => {
		setRendererSnapshot(snapshot);

		expect(rendererSnapshotStore.state).toEqual({ snapshot });

		resetRendererSnapshot();

		expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);
	});

	it("returns to the initial state when a functional update clears the snapshot", () => {
		setRendererSnapshot(snapshot);

		setRendererSnapshot(() => undefined);

		expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);
	});
});

describe("commandPaletteStore", () => {
	it("opens with optional seeded query state", () => {
		openCommandPalette();

		expect(commandPaletteStore.state).toEqual({
			open: true,
			query: "",
			querySeeded: false,
		});

		openCommandPalette("bucket:logs");

		expect(commandPaletteStore.state).toEqual({
			open: true,
			query: "bucket:logs",
			querySeeded: true,
		});
	});

	it("marks typed queries as unseeded", () => {
		openCommandPalette("bucket:logs");

		setCommandPaletteQuery("manifest");

		expect(commandPaletteStore.state).toEqual({
			open: true,
			query: "manifest",
			querySeeded: false,
		});
	});

	it("closes without clearing the query", () => {
		openCommandPalette("bucket:logs");
		setCommandPaletteQuery("manifest");

		closeCommandPalette();

		expect(commandPaletteStore.state).toEqual({
			open: false,
			query: "manifest",
			querySeeded: false,
		});
	});

	it("resets after command completion", () => {
		openCommandPalette("bucket:logs");
		setCommandPaletteQuery("manifest");

		completeCommandPaletteAction();

		expect(commandPaletteStore.state).toEqual({
			open: false,
			query: "",
			querySeeded: false,
		});
	});
});

describe("contextMenuStore", () => {
	it("shows object and bucket context menus as mutually exclusive state", () => {
		const object = objectMenu();
		const bucket = bucketMenu();

		showContextMenu(object);

		expect(contextMenuStore.state).toEqual({
			contextMenu: object,
			bucketContextMenu: undefined,
		});

		showBucketContextMenu(bucket);

		expect(contextMenuStore.state).toEqual({
			contextMenu: undefined,
			bucketContextMenu: bucket,
		});
	});

	it("closes individual menus without resetting the other side", () => {
		const object = objectMenu();
		const bucket = bucketMenu();

		showContextMenu(object);
		closeBucketContextMenu();

		expect(contextMenuStore.state).toEqual({
			contextMenu: object,
			bucketContextMenu: undefined,
		});

		showBucketContextMenu(bucket);
		closeContextMenu();

		expect(contextMenuStore.state).toEqual({
			contextMenu: undefined,
			bucketContextMenu: bucket,
		});
	});

	it("resets all context menu state", () => {
		showContextMenu(objectMenu());

		closeContextMenus();

		expect(contextMenuStore.state).toEqual({});
	});

	it("closes a bucket menu only for its exact trigger owner", () => {
		const menu = { ...bucketMenu(), triggerId: "example-backups" };
		showBucketContextMenu(menu);

		closeBucketContextMenuForTrigger("logs", menu.source);
		closeBucketContextMenuForTrigger(menu.triggerId, {
			...menu.source,
			tabId: "tab-other" as TabId,
		});

		expect(contextMenuStore.state.bucketContextMenu).toBe(menu);

		closeBucketContextMenuForTrigger(menu.triggerId, menu.source);

		expect(contextMenuStore.state.bucketContextMenu).toBeUndefined();
	});
});

describe("transferActivityStore", () => {
	it("updates and resets transfer activity state", () => {
		setTransfers([transfer]);
		setReports([report]);
		dismissWarning("connection:demo:http");

		expect(transferActivityStore.state.transfers).toEqual([transfer]);
		expect(transferActivityStore.state.reports).toEqual([report]);
		expect(transferActivityStore.state.dismissedWarningKeys.has("connection:demo:http")).toBe(true);

		resetTransferActivity();

		expect(transferActivityStore.state).toMatchObject({
			reports: [],
			transfers: [],
		});
		expect(transferActivityStore.state.dismissedWarningKeys.size).toBe(0);
	});

	it("preserves existing reports when snapshot fallback reports arrive late", () => {
		setReports([report]);
		const fallbackReport = {
			...report,
			id: "report-2" as OperationId,
			summary: "Restored report",
		};
		const previous = transferActivityStore.state;

		setReports((current) => (current.length > 0 ? current : [fallbackReport]));

		expect(transferActivityStore.state).toBe(previous);
		expect(transferActivityStore.state.reports).toEqual([report]);
	});

	it("preserves the current state object for duplicate warning dismissals", () => {
		dismissWarning("capability:demo");
		const previous = transferActivityStore.state;

		dismissWarning("capability:demo");

		expect(transferActivityStore.state).toBe(previous);
	});
});

describe("themeModeStore", () => {
	it("cycles theme modes through system, light, and dark", () => {
		themeModeStore.actions.setThemeMode("system");

		cycleThemeMode();
		expect(themeModeStore.state).toBe("light");

		cycleThemeMode();
		expect(themeModeStore.state).toBe("dark");

		cycleThemeMode();
		expect(themeModeStore.state).toBe("system");
	});

	it("labels theme modes for toolbar and palette surfaces", () => {
		expect(themeModeLabel("system")).toBe("System");
		expect(themeModeLabel("light")).toBe("Light");
		expect(themeModeLabel("dark")).toBe("Dark");
	});

	it("accepts only supported theme values", () => {
		expect(themeModeFromValue("system")).toBe("system");
		expect(themeModeFromValue("light")).toBe("light");
		expect(themeModeFromValue("dark")).toBe("dark");
		expect(themeModeFromValue("contrast")).toBeUndefined();
		expect(themeModeFromValue(null)).toBeUndefined();
	});
});

describe("workspace leaf selectors", () => {
	it("narrows the object page to the status the first-run surface renders", () => {
		const status = renderHook(() => useObjectPageStatus());

		expect(status.result.current).toBe("No prefix loaded.");

		act(() => {
			setObjectPage((current) => ({ ...current, status: "End of prefix." }));
		});

		expect(status.result.current).toBe("End of prefix.");
	});

	it("narrows the preview request to the pending flag the inspector renders", () => {
		const pending = renderHook(() => usePreviewPending());

		expect(pending.result.current).toBe(false);

		act(() => {
			setPreviewRequest({ requestId: "preview-1", key: "logs/app.log", canceling: false });
		});

		expect(pending.result.current).toBe(true);

		act(() => {
			setPreviewRequest((current) => (current ? { ...current, canceling: true } : current));
		});

		expect(pending.result.current).toBe(true);
	});
});

describe("filterDraftStore", () => {
	it("sets and clears a draft for a tab", () => {
		setFilterDraft(tabId, "readme");

		expect(filterDraftStore.state).toEqual({
			draft: { tabId, value: "readme" },
		});

		clearFilterDraft();

		expect(filterDraftStore.state).toEqual({});
	});

	it("returns a draft only for its matching tab", () => {
		const matching = renderHook(() => useFilterDraftValue(tabId));
		const mismatched = renderHook(() => useFilterDraftValue(secondTabId));

		act(() => {
			setFilterDraft(tabId, "readme");
		});

		expect(matching.result.current).toBe("readme");
		expect(mismatched.result.current).toBeUndefined();
	});
});

describe("rendererSnapshotStore selectors", () => {
	it("returns stable chrome-action defaults before the renderer snapshot is ready", () => {
		render(createElement(SnapshotSelectorProbe));

		expect(readProbe()).toEqual({
			activeConnectionName: null,
			activeTabBucket: null,
			activeTabId: null,
			capabilityWarnings: [],
			connectionCount: 0,
			firstRun: false,
			importAvailable: false,
			inspectorOpen: false,
			layout: undefined,
			rowSoftCeiling: undefined,
			transferDrawerOpen: false,
		});
	});

	it("selects chrome-action values from the renderer snapshot", () => {
		setRendererSnapshot({
			...snapshot,
			capabilities: {
				...snapshot.capabilities,
				importAwsReadable: false,
				importRcloneReadable: true,
				warnings: ["Desktop integration fallback active."],
			},
			config: {
				...snapshot.config,
				rowSoftCeiling: 5_000,
			},
			state: {
				...snapshot.state,
				layout: {
					...snapshot.state.layout,
					diagnosticsOpen: true,
					inspectorOpen: false,
					transferDrawerOpen: true,
				},
			},
		});

		render(createElement(SnapshotSelectorProbe));

		expect(readProbe()).toEqual({
			activeConnectionName: "AWS",
			activeTabBucket: "demo-bucket",
			activeTabId: snapshotTab.id,
			capabilityWarnings: ["Desktop integration fallback active."],
			connectionCount: 1,
			firstRun: false,
			importAvailable: true,
			inspectorOpen: false,
			layout: {
				diagnosticsOpen: true,
				inspectorOpen: false,
				transferDrawerOpen: true,
			},
			rowSoftCeiling: 5_000,
			transferDrawerOpen: true,
		});
	});

	it("reports first run only once an empty snapshot has an unbound active tab", () => {
		const emptyConfig = { ...snapshot.config, connections: [] };
		setRendererSnapshot({ ...snapshot, config: emptyConfig });

		render(createElement(SnapshotSelectorProbe));

		expect((readProbe() as { firstRun: boolean }).firstRun).toBe(false);

		act(() =>
			setRendererSnapshot({
				...snapshot,
				config: emptyConfig,
				state: {
					...snapshot.state,
					tabs: [{ ...snapshotTab, bucket: undefined, connectionId: undefined }],
				},
			}),
		);

		expect((readProbe() as { firstRun: boolean }).firstRun).toBe(true);
	});
});

function SnapshotSelectorProbe(): ReactElement {
	const activeConnection = useRendererActiveConnection();
	const activeTab = useRendererActiveTab();
	const activeTabId = useRendererActiveTabId();
	const capabilityWarnings = useRendererCapabilityWarnings();
	const connections = useRendererConnections();
	const firstRun = useRendererFirstRun();
	const importAvailable = useRendererImportAvailable();
	const inspectorOpen = useRendererInspectorOpen();
	const layout = useRendererLayout();
	const rowSoftCeiling = useRendererRowSoftCeiling();
	const transferDrawerOpen = useRendererTransferDrawerOpen();
	return createElement(
		"output",
		{ "data-testid": "snapshot-selectors" },
		JSON.stringify({
			activeConnectionName: activeConnection?.displayName ?? null,
			activeTabBucket: activeTab?.bucket ?? null,
			activeTabId: activeTabId ?? null,
			capabilityWarnings,
			connectionCount: connections.length,
			firstRun,
			importAvailable,
			inspectorOpen,
			layout,
			rowSoftCeiling,
			transferDrawerOpen,
		}),
	);
}

function readProbe(): unknown {
	return JSON.parse(screen.getByTestId("snapshot-selectors").textContent ?? "{}");
}
