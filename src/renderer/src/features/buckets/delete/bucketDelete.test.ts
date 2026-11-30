/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type {
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	HeadObjectDetails,
	NormalizedError,
	RendererSnapshot,
	TabId,
} from "../../../../../shared/types.js";
import { beginBucketListRequest, isCurrentBucketListRequest } from "../../../app/request-guards/requestGuards.js";
import { bucketListStore, setBucketListNotice, setBuckets } from "../../../state/bucketListStore.js";
import { isBucketContextMenuOpen, showBucketContextMenu } from "../../../state/contextMenuStore.js";
import type { ConnectionDialogSource } from "../../../state/dialogSources.js";
import type { DialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import {
	getInspectorDetails,
	isObjectPreviewOpen,
	setInspector,
	setPreview,
} from "../../../state/objectDetailsStore.js";
import {
	getFocusedRowId,
	getNavigationRowId,
	getSelectionAnchorRowId,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "../../../state/objectListFocusStore.js";
import { type ObjectPageState, getObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { confirmDeleteBucket, planBucketDeleteConfirmation, requestDeleteBucket } from "./bucketDelete.js";

type DeleteBucketDialog = Extract<DialogState, { kind: "confirm-delete-bucket" }>;

const source: ConnectionDialogSource = { tabId, connectionId };
const otherConnectionId = "connection-2" as ConnectionId;
const focusedRowId = "object:configs/manifest.json";
const loadingNotice = { kind: "loading", message: "Loading." } as const;
const staleStatus = "Bucket context changed. Open the bucket menu again to continue.";
const notEmptyFailure =
	"Delete bucket failed: Bucket is not empty. Remove all objects, object versions, and delete markers, then retry.";

function bucket(overrides: Partial<BucketSummary> = {}): BucketSummary {
	return {
		name: "example-backups",
		status: "verified",
		manuallyPinned: false,
		...overrides,
	};
}

function missingPinnedBucket(name = "missing-archive"): BucketSummary {
	return bucket({ name, status: "error", manuallyPinned: true });
}

function deleteDialog(overrides: Partial<DeleteBucketDialog> = {}): DeleteBucketDialog {
	return {
		kind: "confirm-delete-bucket",
		bucket: bucket(),
		source,
		typed: "example-backups",
		...overrides,
	};
}

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "configs/",
		filterText: "json",
		sort: { column: "size", direction: "desc", complete: true },
		selectedKeys: ["configs/manifest.json"],
		selectedRowIds: [focusedRowId],
		loaded: true,
		historyBack: [{ connectionId, bucket: "example-backups", prefix: "archive/" }],
		historyForward: [{ connectionId, bucket: "example-backups", prefix: "tmp/" }],
		...overrides,
	};
}

function snapshot({
	pinnedBuckets = ["example-backups", "missing-archive"],
	tabs = [tab()],
	activeTabId = tabs[0]?.id,
}: {
	pinnedBuckets?: string[];
	tabs?: BrowseTabState[];
	activeTabId?: TabId;
} = {}): RendererSnapshot {
	const base = makeSnapshot({ ...makeState(), activeTabId, tabs });
	return {
		...base,
		config: {
			...base.config,
			connections: base.config.connections.map((connection) => ({ ...connection, pinnedBuckets })),
		},
	};
}

function loadedPage(): ObjectPageState {
	return {
		rows: [
			{
				id: focusedRowId,
				type: "object",
				key: "configs/manifest.json",
				displayName: "manifest.json",
			},
		],
		isTruncated: false,
		loading: false,
		status: "Loaded configs.",
		fullyLoaded: true,
	};
}

function activateTab(id: TabId): void {
	setRendererSnapshot((current) => current && { ...current, state: { ...current.state, activeTabId: id } });
}

const inspected: HeadObjectDetails = {
	bucket: "example-backups",
	key: "manifest.json",
	escapedKey: "manifest.json",
	s3Uri: "s3://example-backups/manifest.json",
	metadata: {},
};

/**
 * Seeds a loaded workspace with an open delete confirmation, inspector details, a preview, a focused row
 * and a bucket menu.
 */
function setup(
	options: {
		api?: Partial<BuckyApi>;
		buckets?: BucketSummary[];
		dialog?: DialogState;
		snapshot?: RendererSnapshot;
	} = {},
) {
	const initial = options.snapshot ?? snapshot();
	const buckets = options.buckets ?? [bucket()];
	const page = loadedPage();
	setRendererSnapshot(initial);
	setBuckets(buckets);
	setBucketListNotice(loadingNotice);
	setDialog(options.dialog ?? deleteDialog());
	setObjectPage(page);
	setInspector(inspected);
	setPreview({ kind: "json", title: "manifest.json", bytesFetched: 2 });
	setFocusedRowId(focusedRowId);
	setSelectionAnchorRowId(focusedRowId);
	showBucketContextMenu({ x: 0, y: 0, bucket: bucket(), source });
	// The mock api edits the snapshot it is given, so it gets its own copy.
	const api = installMockApi(structuredClone(initial), options.api);
	return {
		api,
		buckets,
		bucketListRequestId: beginBucketListRequest(),
		confirm: confirmDeleteBucket,
		page,
	};
}

function rejecting(error: unknown) {
	return vi.fn<() => Promise<never>>(() => Promise.reject(error));
}

async function lastSavedTabState(api: BuckyApi): Promise<unknown> {
	return vi.mocked(api.updateTab).mock.results.at(-1)?.value;
}

describe("requesting a bucket deletion", () => {
	it("opens delete confirmations for bucket/source pairs", () => {
		setup({ dialog: { kind: "none" } });

		requestDeleteBucket(bucket(), source);

		expect(getDialogState()).toEqual({
			kind: "confirm-delete-bucket",
			bucket: bucket(),
			source,
			typed: "",
		});
	});
});

describe("confirming a bucket deletion", () => {
	it.each([
		{ label: "no dialog is open", dialog: { kind: "none" } satisfies DialogState },
		{ label: "the typed name does not match", dialog: deleteDialog({ typed: "example" }) },
	])("does not confirm when $label", async ({ dialog }) => {
		const { api, confirm } = setup({ dialog });

		await confirm();

		expect(api.deleteBucket).not.toHaveBeenCalled();
		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
	});

	it("deletes inactive buckets without clearing the active tab", async () => {
		const { api, confirm } = setup({
			dialog: deleteDialog({ bucket: bucket({ name: "logs" }), typed: "logs" }),
			buckets: [bucket(), bucket({ name: "logs" })],
		});

		await confirm();

		expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "logs");
		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(bucketListStore.state.buckets).toEqual([bucket()]);
		expect(bucketListStore.state.bucketListNotice).toBeUndefined();
		expect(getObjectPage()).toEqual({ ...loadedPage(), status: "Deleted bucket logs." });
		expect(getInspectorDetails()).toBe(inspected);
		expect(isObjectPreviewOpen()).toBe(true);
	});

	it("clears active deleted buckets and browser detail state", async () => {
		const { api, confirm } = setup();

		await confirm();

		expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups");
		expect(api.updateConnection).toHaveBeenCalledWith({ id: connectionId, pinnedBuckets: ["missing-archive"] });
		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				bucket: undefined,
				prefix: "",
				selectedKeys: [],
				selectedRowIds: [],
				loaded: false,
			}),
		);
		expect(getRendererSnapshot()?.state).toBe(await lastSavedTabState(api));
		expect(getInspectorDetails()).toBeUndefined();
		expect(isBucketContextMenuOpen()).toBe(false);
		expect(isObjectPreviewOpen()).toBe(false);
		expect(getFocusedRowId()).toBeUndefined();
		expect(getNavigationRowId()).toBeUndefined();
		expect(getSelectionAnchorRowId()).toBeUndefined();
		expect(getObjectPage()).toEqual({
			rows: [],
			isTruncated: false,
			loading: false,
			status: "Deleted bucket example-backups. Choose a bucket.",
			fullyLoaded: false,
		});
	});

	it("removes missing pinned buckets from connection config instead of provider delete", async () => {
		const nextSnapshot = snapshot({ pinnedBuckets: ["example-backups"] });
		const { api, confirm } = setup({
			api: { updateConnection: vi.fn<BuckyApi["updateConnection"]>(async () => nextSnapshot) },
			dialog: deleteDialog({ bucket: missingPinnedBucket(), typed: "missing-archive" }),
		});

		await confirm();

		expect(api.deleteBucket).not.toHaveBeenCalled();
		expect(api.updateConnection).toHaveBeenCalledExactlyOnceWith({
			id: connectionId,
			pinnedBuckets: ["example-backups"],
		});
		expect(getRendererSnapshot()?.config).toBe(nextSnapshot.config);
		expect(getObjectPage().status).toBe("Removed pinned bucket missing-archive.");
	});

	it("clears the workspace after removing the active pinned bucket", async () => {
		const pinnedTab = tab({ bucket: "missing-archive", loaded: false });
		const { confirm } = setup({
			dialog: deleteDialog({ bucket: missingPinnedBucket(), typed: "missing-archive" }),
			snapshot: snapshot({ tabs: [pinnedTab] }),
		});

		await confirm();

		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectPage()).toEqual({
			rows: [],
			isTruncated: false,
			loading: false,
			status: "Removed pinned bucket missing-archive. Choose a bucket.",
			fullyLoaded: false,
		});
	});

	it("closes stale confirmations without invoking provider calls", async () => {
		const { api, confirm } = setup({
			snapshot: snapshot({ tabs: [tab({ id: "other-tab" as TabId })] }),
		});

		await confirm();

		expect(api.deleteBucket).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it("keeps active provider failures retryable", async () => {
		const { api, buckets, confirm } = setup({
			api: { deleteBucket: rejecting(new Error("Bucket is not empty.")) },
		});

		await confirm();

		expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups");
		expect(getDialogState()).toEqual({ ...deleteDialog(), error: notEmptyFailure });
		expect(getObjectPage().status).toBe("Loaded configs.");
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(bucketListStore.state.buckets).toBe(buckets);
	});

	it("preserves normalized provider recovery guidance", async () => {
		const networkError = {
			category: "network",
			title: "Connection failed",
			message: "The S3 endpoint could not be reached.",
			hint: "Check the endpoint and network, then retry.",
		} satisfies NormalizedError;
		const { confirm } = setup({ api: { deleteBucket: rejecting(networkError) } });

		await confirm();

		expect(getDialogState()).toMatchObject({
			error: "Delete bucket failed: The S3 endpoint could not be reached. Check the endpoint and network, then retry.",
		});
	});

	it("keeps failed pinned-bucket removals retryable", async () => {
		const dialog = deleteDialog({ bucket: missingPinnedBucket(), typed: "missing-archive" });
		const { api, confirm } = setup({
			api: { updateConnection: rejecting(new Error("Config store unavailable.")) },
			dialog,
		});

		await confirm();

		expect(getDialogState()).toEqual({
			...dialog,
			error: "Remove pinned bucket failed: Config store unavailable.",
		});
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("closes the confirmation as stale when the provider fails after the tab changed", async () => {
		const { api, confirm } = setup({
			snapshot: snapshot({ tabs: [tab(), tab({ id: "other-tab" as TabId })] }),
			api: {
				deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(async () => {
					activateTab("other-tab" as TabId);
					throw new Error("Bucket is not empty.");
				}),
			},
		});

		await confirm();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({ ...loadedPage(), status: staleStatus });
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it.each([
		{
			label: "another bucket's confirmation",
			replacement: deleteDialog({ bucket: bucket({ name: "logs" }), typed: "logs" }),
		},
		{
			label: "a confirmation opened from another tab",
			replacement: deleteDialog({ source: { ...source, tabId: "other-tab" as TabId } }),
		},
	])("leaves $label open when it replaced the confirmed one", async ({ replacement }) => {
		const deletion = Promise.withResolvers<void>();
		const { confirm } = setup({
			api: { deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(() => deletion.promise) },
		});

		const confirmed = confirm();
		setDialog(replacement);
		deletion.resolve();
		await confirmed;

		expect(getDialogState()).toBe(replacement);
	});

	it("reports active tab cleanup failures after deleting the bucket", async () => {
		const { api, confirm } = setup({
			api: { updateTab: rejecting(new Error("State store unavailable.")) },
		});

		await confirm();

		expect(api.deleteBucket).toHaveBeenCalledOnce();
		expect(getObjectPage().status).toContain("local cleanup is incomplete");
		expect(getObjectPage().status).toContain("The remote deletion succeeded");
		expect(getInspectorDetails()).toBeUndefined();
	});

	it("reports active tab cleanup failures after removing an active pinned bucket", async () => {
		const pinnedTab = tab({ bucket: "missing-archive", loaded: false });
		const { api, confirm } = setup({
			api: { updateTab: rejecting(new Error("State store unavailable.")) },
			dialog: deleteDialog({ bucket: missingPinnedBucket(), typed: "missing-archive" }),
			snapshot: snapshot({ tabs: [pinnedTab] }),
		});

		await confirm();

		expect(api.deleteBucket).not.toHaveBeenCalled();
		expect(api.updateConnection).toHaveBeenCalledOnce();
		expect(getObjectPage().status).toContain("local cleanup is incomplete");
		expect(getObjectPage().status).toContain("Reopen or repoint the affected saved tabs.");
		expect(getInspectorDetails()).toBeUndefined();
	});

	it("reconciles the verified pin and every matching persisted tab", async () => {
		const active = tab();
		const matchingInactive = tab({ id: "tab-2" as TabId });
		const otherBucket = tab({ id: "tab-3" as TabId, bucket: "logs" });
		const otherConnection = tab({ id: "tab-4" as TabId, connectionId: otherConnectionId });
		const { api, bucketListRequestId, confirm } = setup({
			dialog: deleteDialog({ bucket: bucket({ manuallyPinned: true }) }),
			snapshot: snapshot({
				pinnedBuckets: ["example-backups"],
				tabs: [active, matchingInactive, otherBucket, otherConnection],
			}),
		});

		await confirm();

		expect(api.updateConnection).toHaveBeenCalledExactlyOnceWith({
			id: source.connectionId,
			pinnedBuckets: [],
		});
		expect(getRendererSnapshot()?.config.connections[0]?.pinnedBuckets).toEqual([]);
		expect(vi.mocked(api.updateTab).mock.calls).toEqual(
			[active, matchingInactive].map((cleared) => [
				{
					...cleared,
					bucket: undefined,
					prefix: "",
					filterText: "",
					sort: undefined,
					selectedKeys: [],
					selectedRowIds: [],
					loaded: false,
					historyBack: [],
					historyForward: [],
				},
			]),
		);
		expect(getRendererSnapshot()?.state).toBe(await lastSavedTabState(api));
		expect(isCurrentBucketListRequest(bucketListRequestId)).toBe(false);
		expect(getInspectorDetails()).toBeUndefined();
		expect(isBucketContextMenuOpen()).toBe(false);
		expect(isObjectPreviewOpen()).toBe(false);
		expect(getObjectPage().status).toBe("Deleted bucket example-backups. Choose a bucket.");
	});

	it("reports post-delete persistence failures as local recovery, not provider failure", async () => {
		const { confirm } = setup({
			api: {
				updateConnection: rejecting(new Error("Settings are read-only")),
				updateTab: rejecting(new Error("State store is unavailable")),
			},
			dialog: deleteDialog({ bucket: bucket({ manuallyPinned: true }) }),
			snapshot: snapshot({ pinnedBuckets: ["example-backups"] }),
		});

		await confirm();

		const { status } = getObjectPage();
		expect(status).toContain("Deleted bucket example-backups");
		expect(status).toContain("local cleanup is incomplete");
		expect(status).toContain("The remote deletion succeeded");
		expect(status).not.toContain("Delete bucket failed");
	});

	it("reconciles saved source tabs without mutating an unrelated active connection", async () => {
		const sourceTab = tab();
		const unrelatedActive = tab({ id: "tab-other-connection" as TabId, connectionId: otherConnectionId });
		const { api, bucketListRequestId, buckets, confirm, page } = setup({
			api: {
				deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(async () => activateTab(unrelatedActive.id)),
			},
			dialog: deleteDialog({ bucket: bucket({ manuallyPinned: true }) }),
			snapshot: snapshot({ pinnedBuckets: ["example-backups"], tabs: [sourceTab, unrelatedActive] }),
		});

		await confirm();

		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: sourceTab.id, bucket: undefined }),
		);
		expect(bucketListStore.state.buckets).toBe(buckets);
		expect(getObjectPage()).toBe(page);
		expect(getInspectorDetails()).toBe(inspected);
		expect(isCurrentBucketListRequest(bucketListRequestId)).toBe(true);
		expect(bucketListStore.state.bucketListNotice).toBe(loadingNotice);
	});

	it("skips local reconciliation when the snapshot is gone after the provider delete", async () => {
		const { api, confirm } = setup({
			api: { deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(async () => setRendererSnapshot(undefined)) },
		});

		await confirm();

		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
	});
});

describe("planning a bucket delete confirmation", () => {
	const activeTab = tab();
	const staleExpectation = { kind: "stale", bucket: bucket(), source };

	it.each([
		{
			label: "no-op for a closed dialog",
			dialog: { kind: "none" } satisfies DialogState,
			tab: activeTab,
			expected: { kind: "noop" },
		},
		{
			label: "no-op until the typed confirmation matches",
			dialog: deleteDialog({ typed: "example" }),
			tab: activeTab,
			expected: { kind: "noop" },
		},
		{
			label: "stale for another active tab",
			dialog: deleteDialog(),
			tab: { ...activeTab, id: "other-tab" as TabId },
			expected: staleExpectation,
		},
		{
			label: "stale without an active tab",
			dialog: deleteDialog(),
			tab: undefined,
			expected: staleExpectation,
		},
		{
			label: "stale for another connection",
			dialog: deleteDialog(),
			tab: { ...activeTab, connectionId: otherConnectionId },
			expected: staleExpectation,
		},
	])("plans $label", ({ dialog, tab: active, expected }) => {
		expect(planBucketDeleteConfirmation(dialog, active, snapshot())).toEqual(expected);
	});

	it("plans provider bucket deletions for active remote buckets", () => {
		expect(planBucketDeleteConfirmation(deleteDialog(), activeTab, snapshot())).toEqual({
			kind: "delete-provider",
			bucket: bucket(),
			removePinnedBucket: false,
			source,
		});
		const pinnedVerified = bucket({ manuallyPinned: true });
		expect(planBucketDeleteConfirmation(deleteDialog({ bucket: pinnedVerified }), activeTab, snapshot())).toEqual({
			kind: "delete-provider",
			bucket: pinnedVerified,
			removePinnedBucket: false,
			source,
		});
	});

	it("plans pinned-bucket removal requests from the current snapshot", () => {
		const missingBucket = missingPinnedBucket();
		const dialog = deleteDialog({ bucket: missingBucket, typed: "missing-archive" });

		expect(planBucketDeleteConfirmation(dialog, activeTab, snapshot())).toEqual({
			kind: "remove-pinned",
			bucket: missingBucket,
			removePinnedBucket: true,
			source,
			update: {
				id: connectionId,
				pinnedBuckets: ["example-backups"],
			},
		});
		expect(planBucketDeleteConfirmation(dialog, activeTab, undefined)).toEqual({
			kind: "stale",
			bucket: missingBucket,
			source,
		});
	});

	it("is stale when the source connection is no longer configured", () => {
		const missingSource = { ...source, connectionId: "missing-connection" as ConnectionId };
		const dialog = deleteDialog({ bucket: missingPinnedBucket(), source: missingSource, typed: "missing-archive" });

		expect(
			planBucketDeleteConfirmation(
				dialog,
				{ ...activeTab, connectionId: missingSource.connectionId },
				snapshot({ pinnedBuckets: ["unrelated"] }),
			),
		).toEqual({ kind: "stale", bucket: dialog.bucket, source: missingSource });
	});

	it("takes the pinned buckets from the source connection only", () => {
		const base = snapshot();
		const sourceConnection = base.config.connections[0]!;
		const multiConnection: RendererSnapshot = {
			...base,
			config: {
				...base.config,
				connections: [{ ...sourceConnection, id: otherConnectionId, pinnedBuckets: ["other"] }, sourceConnection],
			},
		};
		const dialog = deleteDialog({ bucket: missingPinnedBucket(), typed: "missing-archive" });

		expect(planBucketDeleteConfirmation(dialog, activeTab, multiConnection)).toMatchObject({
			kind: "remove-pinned",
			update: { id: connectionId, pinnedBuckets: ["example-backups"] },
		});
	});

	it.each([
		{ label: "every entry of the removed name", name: "logs", pinnedBuckets: ["example-backups", "logs", "logs"] },
		{ label: "nothing when the name is not pinned", name: "missing", pinnedBuckets: ["example-backups"] },
	])("removes $label from the pinned buckets", ({ name, pinnedBuckets }) => {
		const dialog = deleteDialog({ bucket: missingPinnedBucket(name), typed: name });

		expect(planBucketDeleteConfirmation(dialog, activeTab, snapshot({ pinnedBuckets }))).toMatchObject({
			kind: "remove-pinned",
			update: { id: connectionId, pinnedBuckets: ["example-backups"] },
		});
	});
});
