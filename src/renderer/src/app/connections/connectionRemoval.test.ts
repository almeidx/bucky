/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
	AppState,
	BrowseTabState,
	ConnectionId,
	RendererConnectionMetadata,
	RendererSnapshot,
	TabId,
} from "../../../../shared/types.js";
import { enqueueTabWrite } from "../../components/browser/view-state/viewState.js";
import { bucketListStore, setBuckets } from "../../state/bucketListStore.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import { type DialogState, getDialogState, setDialog } from "../../state/dialogStore.js";
import { getFocusedRowId, setFocusedRowId } from "../../state/objectListFocusStore.js";
import { type ObjectPageState, getObjectPage, setObjectPage } from "../../state/objectPageStore.js";
import { getRendererActiveTab, getRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { beginBucketListRequest, isCurrentBucketListRequest } from "../request-guards/requestGuards.js";
import {
	type ConnectionRemovalFollowUp,
	type ConnectionRemovalFollowUpInput,
	STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
	appStateWithClearedActiveTab,
	clearedConnectionObjectPage,
	clearedConnectionSelectionPatch,
	confirmRemoveConnection,
	connectionRemovalFollowUp,
} from "./connectionRemoval.js";

type RemoveConnection = BuckyApi["removeConnection"];
type UpdateTab = BuckyApi["updateTab"];
type SelectConnection = (connectionId: ConnectionId) => Promise<void>;

const connectionId = "connection-1" as ConnectionId;
const fallbackConnectionId = "connection-2" as ConnectionId;
const tabId = "tab-1" as TabId;
const inactiveTabId = "tab-2" as TabId;
const focusedRowId = "object:logs/report.txt";

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "logs/",
		filterText: "report",
		sort: { column: "name", direction: "asc", complete: true },
		selectedKeys: ["logs/report.txt"],
		selectedRowIds: [focusedRowId],
		loaded: true,
		historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
		historyForward: [{ connectionId, bucket: "example-backups", prefix: "archive/" }],
		...overrides,
	};
}

function source(overrides: Partial<ConnectionSelectionSource> = {}): ConnectionSelectionSource {
	return {
		tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "logs/",
		...overrides,
	};
}

function connection(id = connectionId): RendererConnectionMetadata {
	return {
		id,
		displayName: id === connectionId ? "AWS" : "Archive",
		provider: "aws-s3",
		endpoint: "https://s3.amazonaws.com",
		region: "us-east-1",
		addressing: "virtual",
		maskedAccessKeyId: "AKIA...TEST",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: [],
		bucketRegions: {},
		status: "verified",
		secretStorage: "keyring",
		createdAt: "2026-06-22T00:00:00.000Z",
		updatedAt: "2026-06-22T00:00:00.000Z",
	};
}

function removalDialog(): Extract<DialogState, { kind: "confirm-remove-connection" }> {
	return {
		kind: "confirm-remove-connection",
		connection: connection(),
		source: source(),
	};
}

function appState(): AppState {
	return {
		...makeState(),
		activeTabId: tabId,
		tabs: [tab(), tab({ id: inactiveTabId, prefix: "inactive/" })],
	};
}

function rendererSnapshot(connections: RendererConnectionMetadata[], activeTab = tab()): RendererSnapshot {
	const base = makeSnapshot(makeState());
	return {
		...base,
		config: { ...base.config, connections },
		state: { ...base.state, activeTabId: activeTab.id, tabs: [activeTab] },
	};
}

function readyPage(): ObjectPageState {
	return {
		rows: [
			{
				id: focusedRowId,
				type: "object",
				key: "logs/report.txt",
				displayName: "report.txt",
			},
		],
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
	};
}

/**
 * Seeds a window browsing the connection under removal, with a bucket list
 * request in flight and a focused row, so the cleanup has something to clear.
 */
function setup(
	options: {
		activeTab?: BrowseTabState;
		api?: Partial<BuckyApi>;
		dialog?: DialogState;
		selectConnection?: SelectConnection;
	} = {},
) {
	const initial = rendererSnapshot([connection()], options.activeTab);
	setRendererSnapshot(initial);
	setDialog(options.dialog ?? removalDialog());
	setObjectPage(readyPage());
	setBuckets([{ name: "example-backups", status: "verified", manuallyPinned: false }]);
	setFocusedRowId(focusedRowId);
	const bucketListRequestId = beginBucketListRequest();
	// The mock api edits the snapshot it is given, so it gets its own copy.
	const api = installMockApi(structuredClone(initial), options.api);
	const selectConnection = vi.fn<SelectConnection>(options.selectConnection ?? (async () => undefined));

	return {
		api,
		bucketListRequestId,
		confirm: () => confirmRemoveConnection(selectConnection),
		initial,
		selectConnection,
	};
}

describe("confirming a connection removal", () => {
	it("ignores non-removal dialogs", async () => {
		const { api, confirm } = setup({ dialog: { kind: "none" } });

		await confirm();

		expect(api.removeConnection).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("leaves current context when removing an inactive or stale connection", async () => {
		const next = rendererSnapshot([connection(fallbackConnectionId)], tab({ prefix: "" }));
		const { api, confirm, selectConnection } = setup({
			activeTab: tab({ prefix: "archive/" }),
			api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
		});

		await confirm();

		expect(api.removeConnection).toHaveBeenCalledWith(connectionId);
		expect(getRendererSnapshot()?.config).toBe(next.config);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(selectConnection).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("selects fallback connections after removing the active connection", async () => {
		const next = rendererSnapshot([connection(fallbackConnectionId)]);
		const { api, confirm, selectConnection } = setup({
			api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
		});

		await confirm();

		expect(getRendererSnapshot()?.config).toBe(next.config);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(selectConnection).toHaveBeenCalledWith(fallbackConnectionId);
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("records fallback selection failures after closing successful removals", async () => {
		const next = rendererSnapshot([connection(fallbackConnectionId)]);
		const { confirm, selectConnection } = setup({
			api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
			selectConnection: async () => {
				throw new Error("Fallback selection failed.");
			},
		});

		await confirm();

		expect(getRendererSnapshot()?.config).toBe(next.config);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(selectConnection).toHaveBeenCalledWith(fallbackConnectionId);
		expect(getObjectPage().status).toBe("Connection removal failed: Fallback selection failed.");
	});

	it("records removal failures without closing the confirmation dialog", async () => {
		const dialog = removalDialog();
		const { confirm, initial } = setup({
			api: {
				removeConnection: vi.fn<RemoveConnection>(async () => {
					throw new Error("Secret deletion failed.");
				}),
			},
			dialog,
		});

		await confirm();

		expect(getDialogState()).toEqual({
			...dialog,
			error: "Connection removal failed: Secret deletion failed.",
		});
		expect(getRendererSnapshot()).toBe(initial);
		expect(getObjectPage().status).toBe("Connection removal failed: Secret deletion failed.");
	});
});

describe("clearing the active tab after removing the last connection", () => {
	it("clears active tab state when removing the last active connection", async () => {
		const { api, bucketListRequestId, confirm } = setup();

		await confirm();

		const clearedTab = { ...tab(), ...clearedConnectionSelectionPatch() };
		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(clearedTab);
		expect(getRendererActiveTab()).toEqual(clearedTab);
		expect(isCurrentBucketListRequest(bucketListRequestId)).toBe(false);
		expect(getFocusedRowId()).toBeUndefined();
		expect(bucketListStore.state.buckets).toEqual([]);
		expect(getObjectPage()).toEqual({
			rows: [],
			isTruncated: false,
			loading: false,
			status: "Choose a connection.",
			fullyLoaded: false,
		});
	});

	it("does not clear local state when persisted active-tab cleanup reports stale", async () => {
		// A tab write already in flight moves the tab, so the cleanup write queued
		// behind it finds the tab it was meant for gone and stands down.
		const tabMove = Promise.withResolvers<void>();
		const { api, bucketListRequestId, confirm } = setup();
		const earlierWrite = enqueueTabWrite(async () => {
			await tabMove.promise;
			setRendererSnapshot(rendererSnapshot([], tab({ prefix: "archive/" })));
		});

		const confirmation = confirm();
		await vi.waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
		tabMove.resolve();
		await earlierWrite;
		await confirmation;

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(isCurrentBucketListRequest(bucketListRequestId)).toBe(true);
		expect(getFocusedRowId()).toBe(focusedRowId);
		expect(getObjectPage().status).toBe("Ready.");
	});

	it("applies local cleanup when active cleanup persistence fails", async () => {
		const { api, bucketListRequestId, confirm } = setup({
			api: {
				updateTab: vi.fn<UpdateTab>(async () => {
					throw new Error("State store unavailable.");
				}),
			},
		});

		await confirm();

		expect(api.updateTab).toHaveBeenCalledOnce();
		expect(getRendererSnapshot()?.state.tabs).toHaveLength(1);
		expect(getRendererSnapshot()?.state.tabs[0]).toMatchObject({
			connectionId: undefined,
			bucket: undefined,
			prefix: "",
			selectedKeys: [],
		});
		expect(isCurrentBucketListRequest(bucketListRequestId)).toBe(false);
		expect(getFocusedRowId()).toBeUndefined();
		expect(bucketListStore.state.buckets).toEqual([]);
		expect(getObjectPage().status).toBe("Connection removal cleanup failed: State store unavailable.");
	});

	it("suppresses local cleanup failure state after active tab changes", async () => {
		// The tab moves while the tab write is in flight, which is when the source
		// captured at the start of the cleanup can go stale.
		const moved = rendererSnapshot([], tab({ prefix: "archive/" }));
		const { bucketListRequestId, confirm } = setup({
			api: {
				updateTab: vi.fn<UpdateTab>(async () => {
					setRendererSnapshot(moved);
					throw new Error("State store unavailable.");
				}),
			},
		});

		await confirm();

		expect(getRendererSnapshot()).toBe(moved);
		expect(isCurrentBucketListRequest(bucketListRequestId)).toBe(true);
		expect(getFocusedRowId()).toBe(focusedRowId);
		expect(getObjectPage().status).toBe(STALE_CONNECTION_REMOVAL_CLEANUP_STATUS);
	});
});

describe("connectionRemovalFollowUp", () => {
	it.each<{
		name: string;
		input: ConnectionRemovalFollowUpInput;
		expected: ConnectionRemovalFollowUp;
	}>([
		{
			name: "selects a fallback when a sourced active removal has remaining connections",
			input: {
				activeTab: tab(),
				connections: [connection(fallbackConnectionId)],
				removedConnectionId: connectionId,
				source: source(),
			},
			expected: { kind: "select-fallback", connectionId: fallbackConnectionId },
		},
		{
			name: "clears active selection when a sourced active removal has no fallback",
			input: {
				activeTab: tab(),
				connections: [],
				removedConnectionId: connectionId,
				source: source(),
			},
			expected: { kind: "clear-active" },
		},
		{
			name: "leaves current context when the sourced active tab moved on",
			input: {
				activeTab: tab({ prefix: "archive/" }),
				connections: [connection(fallbackConnectionId)],
				removedConnectionId: connectionId,
				source: source(),
			},
			expected: { kind: "leave-current" },
		},
		{
			name: "leaves current context when the removed connection was not active",
			input: {
				activeTab: tab({ connectionId: fallbackConnectionId }),
				connections: [],
				removedConnectionId: connectionId,
			},
			expected: { kind: "leave-current" },
		},
		{
			name: "uses the active tab for unsourced active removals with a fallback",
			input: {
				activeTab: tab(),
				connections: [connection(fallbackConnectionId)],
				removedConnectionId: connectionId,
			},
			expected: { kind: "select-fallback", connectionId: fallbackConnectionId },
		},
		{
			name: "uses the active tab for unsourced active removals without a fallback",
			input: {
				activeTab: tab(),
				connections: [],
				removedConnectionId: connectionId,
			},
			expected: { kind: "clear-active" },
		},
	])("$name", ({ input, expected }) => {
		expect(connectionRemovalFollowUp(input)).toEqual(expected);
	});
});

describe("connection removal cleanup state", () => {
	it("builds the cleared active-tab patch and applies it only to the active tab", () => {
		const patch = clearedConnectionSelectionPatch();
		expect(patch).toEqual({
			connectionId: undefined,
			bucket: undefined,
			prefix: "",
			filterText: "",
			sort: undefined,
			selectedKeys: [],
			selectedRowIds: [],
			loaded: false,
			historyBack: [],
			historyForward: [],
		});

		expect(appStateWithClearedActiveTab(appState(), patch)).toEqual({
			...appState(),
			tabs: [{ ...tab(), ...patch }, tab({ id: inactiveTabId, prefix: "inactive/" })],
		});
	});

	it("builds cleared object pages", () => {
		expect(clearedConnectionObjectPage("Choose a connection.")).toEqual({
			rows: [],
			isTruncated: false,
			loading: false,
			status: "Choose a connection.",
			fullyLoaded: false,
		});
	});
});
