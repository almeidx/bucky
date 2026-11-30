/* @vitest-environment happy-dom */
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, ListPrefixResult, NormalizedError, ObjectRow } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { type DialogState, getDialogState, setDialog } from "../../state/dialogStore.js";
import { getObjectPage, objectPageStore, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { type LoadAllRequestState, requestLifecycleStore } from "../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import {
	beginLoadAllRequest,
	cancelLoadAllRequest,
	invalidateLoadAllRequest,
	setLoadAllPageRequest,
} from "../request-guards/requestGuards.js";
import {
	STALE_LOAD_ALL_STATUS,
	cancelLoadAllRows,
	canceledLoadAllObjectPage,
	cancelingLoadAllObjectPage,
	confirmLoadAll,
	failedLoadAllObjectPage,
	loadAllCancelFailureObjectPage,
	type LoadAllDeps,
	loadAllProgressObjectPage,
	loadAllSoftCeilingObjectPage,
	loadingLoadAllObjectPage,
	requestLoadAll,
	staleLoadAllObjectPage,
} from "./loadAll.js";

type ListPrefix = BuckyApi["listPrefix"];
type LoadAllDialog = Extract<DialogState, { kind: "load-all" }>;

const source: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "logs/",
};
const sort = { column: "lastModified" as const, direction: "asc" as const };
const inFlightPage = {
	rows: [objectRow("logs/a.txt")],
	continuationToken: "next",
	isTruncated: true,
};

function loadAllDialog(overrides: Partial<LoadAllDialog> = {}): LoadAllDialog {
	return {
		kind: "load-all",
		source,
		reason: "manual",
		estimate: {
			estimatedObjects: 1,
			estimatedListRequests: 1,
			estimatedMemoryBytes: 320,
			message: "About 1 object, 1 LIST request, and 320 B RAM may be needed.",
		},
		filterText: "",
		loadedCount: 1,
		...overrides,
	};
}

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "logs/",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

function objectPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
	return {
		rows: [objectRow("logs/a.txt")],
		continuationToken: undefined,
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
		...overrides,
	};
}

function objectRow(key: string): ObjectRow {
	const displayName = key.split("/").at(-1) ?? key;
	return {
		id: key,
		type: "object",
		key,
		displayName,
		size: 100,
		lastModified: "2026-06-22T00:00:00.000Z",
		etag: `"${key}"`,
		storageClass: "STANDARD",
	};
}

function objectRows(count: number): ObjectRow[] {
	return Array.from({ length: count }, (_item, index) => ({
		displayName: `row-${index}.txt`,
		id: `object:row-${index}.txt`,
		key: `row-${index}.txt`,
		type: "object" as const,
	}));
}

function finalPage(): ListPrefixResult {
	return {
		bucket: "example-backups",
		prefix: "logs/",
		rows: [objectRow("logs/b.txt")],
		continuationToken: undefined,
		isTruncated: false,
		loadedCount: 2,
		statusMessage: "Loaded 2 objects.",
	};
}

function respondWithFinalPage(beforeResolving: () => void) {
	return vi.fn<ListPrefix>(async () => {
		beforeResolving();
		return finalPage();
	});
}

function switchToAnotherPrefix(): void {
	setRendererSnapshot(makeSnapshot(makeState(activeTab({ prefix: "archive/" }))));
}

/** Runs `react` as soon as load-all marks the page as loading, before it requests a page. */
function onLoadAllStarted(react: () => void): void {
	const subscription = objectPageStore.subscribe(() => {
		if (getObjectPage().status === "Loading all rows.") {
			subscription.unsubscribe();
			react();
		}
	});
	onTestFinished(() => subscription.unsubscribe());
}

function setup(
	options: {
		activeTab?: BrowseTabState;
		api?: Partial<BuckyApi>;
		dialog?: DialogState;
		isRowSoftCeilingReached?: LoadAllDeps["isRowSoftCeilingReached"];
		page?: ObjectPageState;
		updateVisibleBucketStatus?: LoadAllDeps["updateVisibleBucketStatus"];
	} = {},
) {
	const tab = "activeTab" in options ? options.activeTab : activeTab();
	if (tab) {
		setRendererSnapshot(makeSnapshot(makeState(tab)));
	}
	setObjectPage(options.page ?? objectPage());
	if (options.dialog) {
		setDialog(options.dialog);
	}
	const api = installMockApi(undefined, {
		listPrefix: vi.fn<ListPrefix>(async () => finalPage()),
		...options.api,
	});
	const deps = {
		isRowSoftCeilingReached: vi.fn<LoadAllDeps["isRowSoftCeilingReached"]>(
			options.isRowSoftCeilingReached ?? (() => false),
		),
		openRowSoftCeilingDialog: vi.fn<LoadAllDeps["openRowSoftCeilingDialog"]>(),
		updateViewState: vi.fn<LoadAllDeps["updateViewState"]>(async () => true),
		updateVisibleBucketStatus: vi.fn<LoadAllDeps["updateVisibleBucketStatus"]>(options.updateVisibleBucketStatus),
	};
	return { api, deps };
}

/** A confirmed load-all for a sort: the sort is completed only when every row got loaded. */
function setupLoadForSort(options: Parameters<typeof setup>[0] = {}) {
	return setup({
		dialog: loadAllDialog({ sort }),
		page: objectPage({ continuationToken: "next", isTruncated: true }),
		...options,
	});
}

describe("requestLoadAll", () => {
	it("opens load-all dialogs for active truncated pages", () => {
		const sizeSort = { column: "size" as const, direction: "desc" as const };
		setup({
			activeTab: activeTab({ filterText: "error" }),
			page: objectPage({ isTruncated: true, rows: [objectRow("logs/a.txt")] }),
		});

		requestLoadAll("sort", sizeSort);

		expect(getDialogState()).toEqual({
			kind: "load-all",
			source,
			reason: "sort",
			estimate: {
				estimatedObjects: 1001,
				estimatedListRequests: 2,
				estimatedMemoryBytes: 320320,
				message: "About 1,001 objects, 2 LIST requests, and 312.8 KiB RAM may be needed.",
			},
			filterText: "error",
			loadedCount: 1,
			sort: sizeSort,
		});
	});

	it("does not open load-all dialogs without an active truncated target", () => {
		setup({ activeTab: undefined, page: objectPage({ isTruncated: true }) });
		requestLoadAll();

		expect(getDialogState()).toEqual({ kind: "none" });

		setup({ page: objectPage({ isTruncated: false, rows: [objectRow("logs/a.txt")] }) });
		requestLoadAll();

		expect(getDialogState()).toEqual({ kind: "none" });
	});
});

describe("confirmLoadAll", () => {
	it("ignores confirmation when no load-all dialog is open", async () => {
		const { api, deps } = setup({ page: objectPage({ continuationToken: "next", isTruncated: true }) });

		await confirmLoadAll(deps);

		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(getObjectPage().status).toBe("Ready.");
	});

	it.each([
		{
			name: "closes active dialogs and marks completed sort updates after confirming",
			options: {
				dialog: loadAllDialog({ sort }),
				page: objectPage({ fullyLoaded: true, isTruncated: false }),
			},
			listPrefixCalls: 0,
			viewStateCalls: [[{ sort: { ...sort, complete: true } }, "Sort update failed"]],
			expectedStatus: "Ready.",
		},
		{
			name: "records stale load-all confirmations before running page requests",
			options: {
				activeTab: activeTab({ prefix: "archive/" }),
				dialog: loadAllDialog(),
				page: objectPage({ continuationToken: "next", isTruncated: true }),
			},
			listPrefixCalls: 0,
			viewStateCalls: [],
			expectedStatus: STALE_LOAD_ALL_STATUS,
		},
		{
			name: "does not mark sort complete when load-all stops before finishing",
			options: {
				dialog: loadAllDialog({ sort }),
				isRowSoftCeilingReached: () => true,
				page: objectPage({ continuationToken: "next", fullyLoaded: false, isTruncated: true }),
			},
			listPrefixCalls: 0,
			viewStateCalls: [],
			expectedStatus: "Loaded 1 rows; row soft ceiling reached.",
		},
		{
			name: "skips sort completion when the source goes stale after loading finishes",
			options: {
				dialog: loadAllDialog({ sort }),
				page: objectPage({ continuationToken: "next", fullyLoaded: false, isTruncated: true }),
				updateVisibleBucketStatus: switchToAnotherPrefix,
			},
			listPrefixCalls: 1,
			viewStateCalls: [],
			expectedStatus: STALE_LOAD_ALL_STATUS,
		},
	])("$name", async ({ options, listPrefixCalls, viewStateCalls, expectedStatus }) => {
		const { api, deps } = setup(options);

		await confirmLoadAll(deps);

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(api.listPrefix).toHaveBeenCalledTimes(listPrefixCalls);
		expect(deps.updateViewState.mock.calls).toEqual(viewStateCalls);
		expect(getObjectPage().status).toBe(expectedStatus);
	});

	it.each([
		{
			name: "the source is stale before starting requests",
			options: { activeTab: activeTab({ prefix: "archive/" }) },
			expectedStatus: STALE_LOAD_ALL_STATUS,
		},
		{
			name: "a truncated page has no continuation token",
			options: {
				page: objectPage({ continuationToken: undefined, fullyLoaded: false, isTruncated: true }),
			},
			expectedStatus: "Ready.",
		},
	])("does not start the request lifecycle when $name", async ({ options, expectedStatus }) => {
		const { api, deps } = setupLoadForSort(options);
		let started = false;
		onLoadAllStarted(() => {
			started = true;
		});

		await confirmLoadAll(deps);

		expect(deps.updateViewState).not.toHaveBeenCalled();
		expect(started).toBe(false);
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(getObjectPage().status).toBe(expectedStatus);
	});

	it("loads remaining pages into the object page and verifies the bucket", async () => {
		let requestDuringListing: LoadAllRequestState | undefined;
		const { api, deps } = setupLoadForSort({
			api: {
				listPrefix: respondWithFinalPage(() => {
					requestDuringListing = requestLifecycleStore.state.loadAllRequest;
				}),
			},
		});

		await confirmLoadAll(deps);

		expect(deps.updateViewState).toHaveBeenCalledOnce();
		expect(api.listPrefix).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			prefix: "logs/",
			continuationToken: "next",
			requestId: "load-all-1",
		});
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
		expect(requestDuringListing).toEqual({ requestId: "load-all-1", loadedCount: 1, canceling: false });
		expect(requestLifecycleStore.state.loadAllRequest).toBeUndefined();
		expect(getObjectPage()).toMatchObject({
			rows: [objectRow("logs/a.txt"), objectRow("logs/b.txt")],
			continuationToken: undefined,
			isTruncated: false,
			loading: false,
			status: "Loaded 2 objects.",
			fullyLoaded: true,
		});
	});

	it.each([
		{
			name: "cancellation is already requested",
			options: {},
			whenStarted: cancelLoadAllRequest,
			softCeilingCalls: [] as number[][],
			expectedPage: {
				...inFlightPage,
				loading: false,
				status: "Load all canceled after 1 loaded.",
			},
		},
		{
			name: "the row soft ceiling is reached",
			options: { isRowSoftCeilingReached: () => true },
			whenStarted: undefined,
			softCeilingCalls: [[1]],
			expectedPage: {
				...inFlightPage,
				loading: false,
				status: "Loaded 1 rows; row soft ceiling reached.",
				fullyLoaded: false,
			},
		},
		{
			name: "the load-all request is superseded",
			options: {},
			whenStarted: invalidateLoadAllRequest,
			softCeilingCalls: [] as number[][],
			expectedPage: { ...inFlightPage, loading: true, status: "Loading all rows." },
		},
	])(
		"stops before requesting another page when $name",
		async ({ options, whenStarted, softCeilingCalls, expectedPage }) => {
			const { api, deps } = setupLoadForSort(options);
			if (whenStarted) {
				onLoadAllStarted(whenStarted);
			}

			await confirmLoadAll(deps);

			expect(deps.updateViewState).not.toHaveBeenCalled();
			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(deps.openRowSoftCeilingDialog.mock.calls).toEqual(softCeilingCalls);
			expect(getObjectPage()).toMatchObject(expectedPage);
		},
	);

	it("stops after merging a page when the row soft ceiling is reached", async () => {
		const { api, deps } = setupLoadForSort({
			isRowSoftCeilingReached: (loadedCount) => loadedCount >= 2,
		});

		await confirmLoadAll(deps);

		expect(deps.updateViewState).not.toHaveBeenCalled();
		expect(api.listPrefix).toHaveBeenCalledOnce();
		expect(deps.openRowSoftCeilingDialog).toHaveBeenCalledWith(2);
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
		expect(getObjectPage()).toMatchObject({
			rows: [objectRow("logs/a.txt"), objectRow("logs/b.txt")],
			continuationToken: undefined,
			isTruncated: false,
			loading: false,
			status: "Loaded 2 rows; row soft ceiling reached.",
			fullyLoaded: true,
		});
	});

	it.each([
		{
			name: "cancellation was requested mid-flight",
			duringListing: cancelLoadAllRequest,
			expectedPage: {
				...inFlightPage,
				loading: false,
				status: "Load all canceled after 1 loaded.",
			},
		},
		{
			name: "the load-all request was superseded mid-flight",
			duringListing: invalidateLoadAllRequest,
			expectedPage: { ...inFlightPage, loading: true, status: "Loading all rows." },
		},
		{
			name: "the source went stale mid-flight",
			duringListing: switchToAnotherPrefix,
			expectedPage: { ...inFlightPage, loading: false, status: STALE_LOAD_ALL_STATUS },
		},
	])("ignores a late continuation response when $name", async ({ duringListing, expectedPage }) => {
		const { deps } = setupLoadForSort({ api: { listPrefix: respondWithFinalPage(duringListing) } });

		await confirmLoadAll(deps);

		expect(deps.updateViewState).not.toHaveBeenCalled();
		expect(deps.updateVisibleBucketStatus).not.toHaveBeenCalled();
		expect(getObjectPage()).toMatchObject(expectedPage);
	});

	it("preserves loaded rows and marks the visible bucket erroring when continuation loading fails", async () => {
		const normalized = {
			category: "network",
			title: "Provider offline",
			message: "The provider is offline.",
			hint: "Check the endpoint.",
		} satisfies NormalizedError;
		const { deps } = setupLoadForSort({
			api: {
				listPrefix: vi.fn<ListPrefix>(async () => {
					throw normalized;
				}),
			},
		});

		await confirmLoadAll(deps);

		expect(deps.updateViewState).not.toHaveBeenCalled();
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "error", normalized);
		expect(getObjectPage()).toMatchObject({
			...inFlightPage,
			loading: false,
			status: "The provider is offline.",
		});
	});
});

describe("cancelLoadAllRows", () => {
	it("cancels active load-all requests and reports cancel IPC failures in the page status", async () => {
		const { api } = setup({
			api: {
				cancelListPrefixRequest: vi.fn<BuckyApi["cancelListPrefixRequest"]>(async () => {
					throw new Error("Cancel IPC unavailable.");
				}),
			},
		});
		const cancelState = beginLoadAllRequest(10);
		setLoadAllPageRequest(cancelState, "load-all-page-1", 10);

		cancelLoadAllRows();

		expect(cancelState.canceled).toBe(true);
		expect(requestLifecycleStore.state.loadAllRequest).toMatchObject({ canceling: true });
		expect(getObjectPage().status).toBe("Canceling load all.");
		await vi.waitFor(() => expect(getObjectPage().status).toBe("Cancel load all failed: Cancel IPC unavailable."));
		expect(vi.mocked(api.cancelListPrefixRequest).mock.calls).toEqual([["load-all-page-1"]]);
	});

	it("does not write canceling state when no load-all request is active", async () => {
		const { api } = setup();

		cancelLoadAllRows();
		await Promise.resolve();

		expect(api.cancelListPrefixRequest).not.toHaveBeenCalled();
		expect(getObjectPage().status).toBe("Ready.");
	});

	it("marks canceling state without IPC when active requests have no page request id", async () => {
		const { api } = setup();
		const cancelState = beginLoadAllRequest(10);

		cancelLoadAllRows();
		await Promise.resolve();

		expect(cancelState.canceled).toBe(true);
		expect(api.cancelListPrefixRequest).not.toHaveBeenCalled();
		expect(getObjectPage().status).toBe("Canceling load all.");
	});
});

describe("load-all progress pages", () => {
	it("builds progress pages for continuing and complete load-all responses", () => {
		const rows = objectRows(3);

		expect(
			loadAllProgressObjectPage({
				rows,
				continuationToken: "more",
				isTruncated: true,
				statusMessage: "Loaded page.",
			}),
		).toEqual({
			rows,
			continuationToken: "more",
			isTruncated: true,
			loading: true,
			status: "Loading all rows (3 loaded).",
			fullyLoaded: false,
		});
		expect(
			loadAllProgressObjectPage({
				rows,
				continuationToken: undefined,
				isTruncated: false,
				statusMessage: "Loaded 3 rows.",
			}),
		).toEqual({
			rows,
			continuationToken: undefined,
			isTruncated: false,
			loading: false,
			status: "Loaded 3 rows.",
			fullyLoaded: true,
		});
	});

	it("builds failed pages while preserving exact fallback semantics", () => {
		const rows = objectRows(2);

		expect(
			failedLoadAllObjectPage({
				rows,
				continuationToken: "next",
				isTruncated: true,
				status: "Provider unavailable.",
			}),
		).toEqual({
			rows,
			continuationToken: "next",
			isTruncated: true,
			loading: false,
			status: "Provider unavailable.",
			fullyLoaded: false,
		});
		expect(
			failedLoadAllObjectPage({
				rows,
				continuationToken: undefined,
				isTruncated: false,
			}).status,
		).toBe("Load all failed.");
		expect(
			failedLoadAllObjectPage({
				rows,
				continuationToken: undefined,
				isTruncated: false,
				status: "",
			}).status,
		).toBe("");
	});
});

describe("load-all status pages", () => {
	it("builds loading, canceling, cancel-failure, and stale page updates from the current page", () => {
		const page: ObjectPageState = {
			rows: objectRows(1),
			continuationToken: "next",
			isTruncated: true,
			loading: false,
			status: "Loaded first page.",
			fullyLoaded: false,
		};

		expect(loadingLoadAllObjectPage(page)).toEqual({
			...page,
			loading: true,
			status: "Loading all rows.",
		});
		expect(cancelingLoadAllObjectPage(page)).toEqual({
			...page,
			status: "Canceling load all.",
		});
		expect(loadAllCancelFailureObjectPage(page, "Cancel load all", "IPC unavailable.")).toEqual({
			...page,
			status: "Cancel load all failed: IPC unavailable.",
		});
		expect(staleLoadAllObjectPage({ ...page, loading: true })).toEqual({
			...page,
			loading: false,
			status: STALE_LOAD_ALL_STATUS,
		});
	});
});

describe("load-all terminal pages", () => {
	it("builds canceled and row-ceiling pages with count-based statuses", () => {
		const rows = objectRows(1200);
		const snapshot = {
			rows,
			continuationToken: "next-page",
			isTruncated: true,
		};

		expect(canceledLoadAllObjectPage(snapshot)).toEqual({
			rows,
			continuationToken: "next-page",
			isTruncated: true,
			loading: false,
			status: "Load all canceled after 1,200 loaded.",
			fullyLoaded: false,
		});
		expect(loadAllSoftCeilingObjectPage(snapshot)).toEqual({
			rows,
			continuationToken: "next-page",
			isTruncated: true,
			loading: false,
			status: "Loaded 1,200 rows; row soft ceiling reached.",
			fullyLoaded: false,
		});
	});
});
