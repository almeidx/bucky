/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState, ListPrefixResult, NormalizedError, ObjectRow } from "../../../../../shared/types.js";
import {
	beginPageListRequest,
	isPrefetchContinuationActive,
	setPrefetchContinuation,
} from "../../../app/request-guards/requestGuards.js";
import { appUiStore, setOpeningBucket } from "../../../state/appUiStore.js";
import { bucketListStore } from "../../../state/bucketListStore.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { type PageListRequestState, requestLifecycleStore } from "../../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { cancelPageListRequest, prefetchNextPage, refreshPrefix, restoredPrefixTab } from "./prefixListing.js";

type ListPrefix = BuckyApi["listPrefix"];

const existingRow: ObjectRow = {
	id: "object:logs/existing.log",
	type: "object",
	key: "logs/existing.log",
	displayName: "existing.log",
};

const nextRow: ObjectRow = {
	id: "object:logs/next.log",
	type: "object",
	key: "logs/next.log",
	displayName: "next.log",
};

function objectPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
	return {
		rows: [existingRow],
		continuationToken: "page-2",
		isTruncated: true,
		loading: false,
		status: "Loaded first page.",
		fullyLoaded: false,
		...overrides,
	};
}

function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
	return {
		bucket: "example-backups",
		prefix: "logs/",
		rows: [nextRow],
		isTruncated: false,
		loadedCount: 2,
		statusMessage: "End of prefix.",
		...overrides,
	};
}

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "logs/",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		...overrides,
	};
}

/**
 * Seeds the stores with a listed prefix; `activeTab: undefined` leaves the app without a snapshot,
 * and so without a row soft ceiling.
 */
function setup(
	options: {
		activeTab?: BrowseTabState;
		rowSoftCeiling?: number;
		listPrefix?: ListPrefix;
		page?: ObjectPageState;
	} = {},
) {
	const activeTab = "activeTab" in options ? options.activeTab : tab();
	if (activeTab) {
		const snapshot = makeSnapshot(makeState(activeTab));
		setRendererSnapshot({
			...snapshot,
			config: { ...snapshot.config, rowSoftCeiling: options.rowSoftCeiling ?? snapshot.config.rowSoftCeiling },
		});
	}
	setObjectPage(options.page ?? objectPage());
	const api = installMockApi(undefined, {
		listPrefix: options.listPrefix ?? vi.fn<ListPrefix>(async () => listResult()),
	});
	return { api };
}

function pageListRequest() {
	return requestLifecycleStore.state.pageListRequest;
}

function bucketStatuses() {
	return bucketListStore.state.buckets.map(({ name, status, error }) => ({ name, status, error }));
}

describe("prefetchNextPage guards", () => {
	it.each<{ name: string; options: Parameters<typeof setup>[0] }>([
		{ name: "without an active tab", options: { activeTab: undefined } },
		{
			name: "without a continuation token",
			options: { page: objectPage({ continuationToken: undefined }) },
		},
		{
			name: "while the page is already loading",
			options: { page: objectPage({ loading: true }) },
		},
		{
			name: "without a connection on the active tab",
			options: { activeTab: tab({ connectionId: undefined }) },
		},
		{
			name: "without a bucket on the active tab",
			options: { activeTab: tab({ bucket: undefined }) },
		},
	])("does not prefetch $name", async ({ options }) => {
		const { api } = setup(options);

		await prefetchNextPage();

		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(pageListRequest()).toBeUndefined();
	});

	it("does not duplicate active continuation prefetches", async () => {
		const { api } = setup();
		setPrefetchContinuation("page-2");

		await prefetchNextPage();

		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(pageListRequest()).toBeUndefined();
		expect(isPrefetchContinuationActive("page-2")).toBe(true);
	});

	it("opens the row soft-ceiling dialog before starting requests", async () => {
		const { api } = setup({ rowSoftCeiling: 1 });

		await prefetchNextPage();

		expect(getDialogState()).toMatchObject({ kind: "row-ceiling", loadedCount: 1 });
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(pageListRequest()).toBeUndefined();
		expect(isPrefetchContinuationActive("page-2")).toBe(false);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			continuationMessage: "Loaded 1 rows; row soft ceiling reached.",
			continuationStatus: "row-ceiling",
			status: "Loaded 1 rows; row soft ceiling reached.",
		});
	});

	it("cleans up when the prefix context is stale before loading", async () => {
		const { api } = setup();
		// Nothing is awaited before the request starts, so the tab can only move under a store subscriber.
		const subscription = requestLifecycleStore.subscribe(() => {
			if (pageListRequest()) {
				setRendererSnapshot(makeSnapshot(makeState(tab({ prefix: "archive/" }))));
			}
		});

		await prefetchNextPage();
		subscription.unsubscribe();

		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(isPrefetchContinuationActive("page-2")).toBe(false);
		expect(pageListRequest()).toBeUndefined();
		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Prefix context changed. Refresh again to continue.",
		});
	});
});

describe("prefetchNextPage responses", () => {
	it("loads and merges the next page while marking the bucket verified", async () => {
		let requestDuringListing: PageListRequestState | undefined;
		let continuationActiveDuringListing = false;
		const { api } = setup({
			listPrefix: vi.fn<ListPrefix>(async () => {
				requestDuringListing = pageListRequest();
				continuationActiveDuringListing = isPrefetchContinuationActive("page-2");
				return listResult();
			}),
		});

		await prefetchNextPage();

		expect(requestDuringListing).toEqual({ requestId: "prefetch-1", kind: "prefetch", canceling: false });
		expect(continuationActiveDuringListing).toBe(true);
		expect(api.listPrefix).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			prefix: "logs/",
			continuationToken: "page-2",
			requestId: "prefetch-1",
		});
		expect(getObjectPage()).toEqual({
			rows: [existingRow, nextRow],
			continuationToken: undefined,
			continuationMessage: undefined,
			continuationStatus: undefined,
			isTruncated: false,
			loading: false,
			status: "Loaded 2 rows. End of prefix.",
			fullyLoaded: true,
		});
		expect(bucketStatuses()).toEqual([{ name: "example-backups", status: "verified", error: undefined }]);
		expect(isPrefetchContinuationActive("page-2")).toBe(false);
		expect(pageListRequest()).toBeUndefined();
	});

	it.each<{ name: string; settle: () => Promise<ListPrefixResult> }>([
		{ name: "responses", settle: async () => listResult() },
		{
			name: "failures",
			settle: async () => {
				throw new Error("Request canceled late.");
			},
		},
	])("reports canceled prefetch $name without appending rows", async ({ settle }) => {
		const { api } = setup({
			listPrefix: vi.fn<ListPrefix>(() => {
				cancelPageListRequest();
				return settle();
			}),
		});

		await prefetchNextPage();

		expect(api.cancelListPrefixRequest).toHaveBeenCalledWith("prefetch-1");
		expect(bucketStatuses()).toEqual([]);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			continuationMessage: undefined,
			continuationStatus: undefined,
			loading: false,
			status: "Next page load canceled.",
		});
	});

	it("ignores superseded prefetch responses while still cleaning up", async () => {
		setup({
			listPrefix: vi.fn<ListPrefix>(async () => {
				beginPageListRequest("refresh");
				return listResult();
			}),
		});

		await prefetchNextPage();

		expect(bucketStatuses()).toEqual([]);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({
			...objectPage(),
			continuationMessage: undefined,
			continuationStatus: undefined,
			loading: true,
			status: "Loading next page.",
		});
		expect(isPrefetchContinuationActive("page-2")).toBe(false);
		expect(pageListRequest()).toMatchObject({ requestId: "prefix-2", kind: "refresh" });
	});

	it("opens the row soft-ceiling dialog after merged rows reach the ceiling", async () => {
		setup({
			rowSoftCeiling: 2,
			listPrefix: vi.fn<ListPrefix>(async () =>
				listResult({
					continuationToken: "page-3",
					isTruncated: true,
					statusMessage: "More rows available.",
				}),
			),
		});

		await prefetchNextPage();

		expect(getObjectPage()).toEqual({
			rows: [existingRow, nextRow],
			continuationToken: "page-3",
			continuationMessage: "Loaded 2 rows; row soft ceiling reached.",
			continuationStatus: "row-ceiling",
			isTruncated: true,
			loading: false,
			status: "Loaded 2 rows; row soft ceiling reached.",
			fullyLoaded: false,
		});
		expect(bucketStatuses()).toEqual([{ name: "example-backups", status: "verified", error: undefined }]);
		expect(getDialogState()).toMatchObject({ kind: "row-ceiling", loadedCount: 2 });
	});

	it("marks the bucket erroring and clears page loading after prefetch failures", async () => {
		const error: NormalizedError = {
			category: "network",
			title: "Provider offline",
			message: "The provider is offline.",
			hint: "Check the endpoint.",
		};
		setup({
			listPrefix: vi.fn<ListPrefix>(async () => {
				throw error;
			}),
		});

		await prefetchNextPage();

		expect(bucketStatuses()).toEqual([{ name: "example-backups", status: "error", error }]);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			continuationMessage: "Couldn't load more objects: The provider is offline.",
			continuationStatus: "failed",
			loading: false,
			status: "Couldn't load more objects: The provider is offline.",
		});
	});
});

describe("refreshPrefix supersession", () => {
	it("clears a bucket pending marker before starting a refresh request", async () => {
		const listing = Promise.withResolvers<never>();
		setup({ listPrefix: vi.fn<ListPrefix>(() => listing.promise) });
		setOpeningBucket({ bucket: "example-backups", connectionId, tabId });

		const refresh = refreshPrefix(tab());

		expect(appUiStore.state.openingBucket).toBeUndefined();
		listing.reject(new Error("Stopped after supersession assertion."));
		await refresh;
	});
});

describe("restoredPrefixTab", () => {
	const docsRow: ObjectRow = {
		id: "object:docs/report.txt",
		type: "object",
		key: "docs/report.txt",
		displayName: "report.txt",
	};

	it("keeps only the restored selection the provider still returns", () => {
		expect(
			restoredPrefixTab(
				tab({
					loaded: false,
					selectedKeys: ["docs/report.txt", "docs/missing.txt"],
					selectedRowIds: ["object:docs/report.txt", "object:docs/missing.txt"],
				}),
				[docsRow],
			),
		).toEqual({
			...tab(),
			loaded: true,
			selectedKeys: ["docs/report.txt"],
			selectedRowIds: ["object:docs/report.txt"],
		});
	});

	it("rebuilds legacy restored row ids from selected keys", () => {
		expect(
			restoredPrefixTab(tab({ loaded: false, selectedKeys: ["docs/report.txt"], selectedRowIds: [] }), [docsRow]),
		).toMatchObject({
			loaded: true,
			selectedKeys: ["docs/report.txt"],
			selectedRowIds: ["object:docs/report.txt"],
		});
	});
});
