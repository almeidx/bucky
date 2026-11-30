/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, ListPrefixResult, NormalizedError, ObjectRow } from "../../../../shared/types.js";
import { appUiStore, setOpeningBucket } from "../../state/appUiStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { type PageListRequestState, requestLifecycleStore } from "../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import {
	beginPageListRequest,
	isPrefetchContinuationActive,
	setPrefetchContinuation,
} from "../request-guards/requestGuards.js";
import { cancelPageListRequest, prefetchNextPage, refreshPrefix } from "./prefixListing.js";
import type { PrefixListingDeps } from "./prefixPageListTypes.js";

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

/** Seeds the stores with a listed prefix; `activeTab: undefined` leaves the app without a snapshot. */
function setup(
	options: {
		activeTab?: BrowseTabState;
		isRowSoftCeilingReached?: PrefixListingDeps["isRowSoftCeilingReached"];
		listPrefix?: ListPrefix;
		page?: ObjectPageState;
	} = {},
) {
	const activeTab = "activeTab" in options ? options.activeTab : tab();
	if (activeTab) {
		setRendererSnapshot(makeSnapshot(makeState(activeTab)));
	}
	setObjectPage(options.page ?? objectPage());
	const api = installMockApi(undefined, {
		listPrefix: options.listPrefix ?? vi.fn<ListPrefix>(async () => listResult()),
	});
	const deps = {
		isRowSoftCeilingReached: vi.fn<PrefixListingDeps["isRowSoftCeilingReached"]>(
			options.isRowSoftCeilingReached ?? (() => false),
		),
		openRowSoftCeilingDialog: vi.fn<PrefixListingDeps["openRowSoftCeilingDialog"]>(),
		updateVisibleBucketStatus: vi.fn<PrefixListingDeps["updateVisibleBucketStatus"]>(),
	};
	return { api, deps };
}

function pageListRequest() {
	return requestLifecycleStore.state.pageListRequest;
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
		const { api, deps } = setup(options);

		await prefetchNextPage(deps);

		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(pageListRequest()).toBeUndefined();
	});

	it("does not duplicate active continuation prefetches", async () => {
		const { api, deps } = setup();
		setPrefetchContinuation("page-2");

		await prefetchNextPage(deps);

		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(pageListRequest()).toBeUndefined();
		expect(isPrefetchContinuationActive("page-2")).toBe(true);
	});

	it("opens the row soft-ceiling dialog before starting requests", async () => {
		const { api, deps } = setup({ isRowSoftCeilingReached: () => true });

		await prefetchNextPage(deps);

		expect(deps.openRowSoftCeilingDialog).toHaveBeenCalledWith(1);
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
		const { api, deps } = setup({
			isRowSoftCeilingReached: () => {
				setRendererSnapshot(makeSnapshot(makeState(tab({ prefix: "archive/" }))));
				return false;
			},
		});

		await prefetchNextPage(deps);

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
		const { api, deps } = setup({
			listPrefix: vi.fn<ListPrefix>(async () => {
				requestDuringListing = pageListRequest();
				continuationActiveDuringListing = isPrefetchContinuationActive("page-2");
				return listResult();
			}),
		});

		await prefetchNextPage(deps);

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
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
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
		const { api, deps } = setup({
			listPrefix: vi.fn<ListPrefix>(() => {
				cancelPageListRequest();
				return settle();
			}),
		});

		await prefetchNextPage(deps);

		expect(api.cancelListPrefixRequest).toHaveBeenCalledWith("prefetch-1");
		expect(deps.updateVisibleBucketStatus).not.toHaveBeenCalled();
		expect(getObjectPage()).toEqual({
			...objectPage(),
			continuationMessage: undefined,
			continuationStatus: undefined,
			loading: false,
			status: "Next page load canceled.",
		});
	});

	it("ignores superseded prefetch responses while still cleaning up", async () => {
		const { deps } = setup({
			listPrefix: vi.fn<ListPrefix>(async () => {
				beginPageListRequest("refresh");
				return listResult();
			}),
		});

		await prefetchNextPage(deps);

		expect(deps.updateVisibleBucketStatus).not.toHaveBeenCalled();
		expect(deps.openRowSoftCeilingDialog).not.toHaveBeenCalled();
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
		const { deps } = setup({
			isRowSoftCeilingReached: (loadedCount) => loadedCount === 2,
			listPrefix: vi.fn<ListPrefix>(async () =>
				listResult({
					continuationToken: "page-3",
					isTruncated: true,
					statusMessage: "More rows available.",
				}),
			),
		});

		await prefetchNextPage(deps);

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
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
		expect(deps.openRowSoftCeilingDialog).toHaveBeenCalledWith(2);
	});

	it("marks the bucket erroring and clears page loading after prefetch failures", async () => {
		const error: NormalizedError = {
			category: "network",
			title: "Provider offline",
			message: "The provider is offline.",
			hint: "Check the endpoint.",
		};
		const { deps } = setup({
			listPrefix: vi.fn<ListPrefix>(async () => {
				throw error;
			}),
		});

		await prefetchNextPage(deps);

		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "error", error);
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
		const { deps } = setup({ listPrefix: vi.fn<ListPrefix>(() => listing.promise) });
		setOpeningBucket({ bucket: "example-backups", connectionId, tabId });

		const refresh = refreshPrefix(deps, tab());

		expect(appUiStore.state.openingBucket).toBeUndefined();
		listing.reject(new Error("Stopped after supersession assertion."));
		await refresh;
	});
});
