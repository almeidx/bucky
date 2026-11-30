/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, BrowseTabState, BucketSummary, ObjectRow, TabId } from "../../../../shared/types.js";
import {
	CLEARED_TAB_DETAIL_STATE,
	readTabDetailState,
	seedTabDetailState,
} from "../../app/tabDetailStateTestFixtures.js";
import { appUiStore, setOpeningBucket } from "../../state/appUiStore.js";
import { bucketListStore, setBuckets } from "../../state/bucketListStore.js";
import { emptyObjectPage, getObjectPage, setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { nextTick } from "../../test/appTestAsync.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { activateTabFromStrip, closeTab, isStaleActivationResponse, isStaleCloseResponse } from "./tabLifecycle.js";

type ListPrefix = BuckyApi["listPrefix"];
type ListPrefixResult = Awaited<ReturnType<ListPrefix>>;

const row: ObjectRow = {
	displayName: "manifest.json",
	id: "object:manifest.json",
	key: "manifest.json",
	type: "object",
};

const listedBuckets: BucketSummary[] = [{ name: "previously-listed", status: "verified", manuallyPinned: false }];

const loadedPage = {
	...emptyObjectPage("No prefix loaded."),
	fullyLoaded: true,
	rows: [row],
	status: "End of prefix.",
};

describe("stale tab activation responses", () => {
	it("detects stale activation responses from source and returned state", () => {
		const target = tab({ bucket: "example-backups" });
		const source = {
			tabId: target.id,
			connectionId,
			bucket: "example-backups",
			prefix: "",
		};

		expect(
			isStaleActivationResponse({
				activeTab: tab({ bucket: "example-backups" }),
				source,
				state: appState(target),
				target,
			}),
		).toBe(false);
		expect(
			isStaleActivationResponse({
				activeTab: tab({ bucket: "logs" }),
				source,
				state: appState(target),
				target,
			}),
		).toBe(true);
		expect(
			isStaleActivationResponse({
				activeTab: tab({ bucket: "example-backups" }),
				source,
				state: appState(tab({ bucket: "logs" })),
				target,
			}),
		).toBe(true);
	});

	it("accepts the target snapshot arriving before the activation promise settles", () => {
		const sourceTab = tab({
			bucket: undefined,
			connectionId: undefined,
			id: "tab-source" as TabId,
		});
		const target = tab({ id: "tab-target" as TabId });

		expect(
			isStaleActivationResponse({
				activeTab: target,
				source: {
					tabId: sourceTab.id,
					connectionId: sourceTab.connectionId,
					bucket: sourceTab.bucket,
					prefix: sourceTab.prefix,
				},
				state: appState(target),
				target,
			}),
		).toBe(false);
	});
});

describe("stale tab close responses", () => {
	it("accepts the original tab and the response successor while rejecting unrelated changes", () => {
		const activeBeforeClose = tab({ bucket: "example-backups" });
		const responseSuccessor = tab({ id: "tab-successor" as TabId, bucket: "logs" });
		const source = {
			tabId: activeBeforeClose.id,
			connectionId,
			bucket: "example-backups",
			prefix: "",
		};

		expect(
			isStaleCloseResponse({
				activeAfterClose: tab({ bucket: "example-backups" }),
				activeBeforeClose,
				closingActiveTab: true,
				responseActiveTab: responseSuccessor,
				source,
			}),
		).toBe(false);
		expect(
			isStaleCloseResponse({
				activeAfterClose: responseSuccessor,
				activeBeforeClose,
				closingActiveTab: true,
				responseActiveTab: responseSuccessor,
				source,
			}),
		).toBe(false);
		expect(
			isStaleCloseResponse({
				activeAfterClose: tab({ id: "tab-unrelated" as TabId, bucket: "logs" }),
				activeBeforeClose,
				closingActiveTab: true,
				responseActiveTab: responseSuccessor,
				source,
			}),
		).toBe(true);
		expect(
			isStaleCloseResponse({
				activeAfterClose: { ...responseSuccessor, prefix: "newer/" },
				activeBeforeClose,
				closingActiveTab: true,
				responseActiveTab: responseSuccessor,
				source,
			}),
		).toBe(true);
		expect(
			isStaleCloseResponse({
				activeAfterClose: tab({ bucket: "logs" }),
				activeBeforeClose,
				closingActiveTab: true,
				responseActiveTab: responseSuccessor,
				source,
			}),
		).toBe(true);
		expect(
			isStaleCloseResponse({
				activeAfterClose: undefined,
				activeBeforeClose,
				closingActiveTab: true,
				responseActiveTab: responseSuccessor,
				source: undefined,
			}),
		).toBe(false);
	});

	it("detects stale inactive close responses when the active tab changed", () => {
		const activeBeforeClose = tab({ id: "tab-active" as TabId });

		expect(
			isStaleCloseResponse({
				activeAfterClose: tab({ id: activeBeforeClose.id }),
				activeBeforeClose,
				closingActiveTab: false,
			}),
		).toBe(false);
		expect(
			isStaleCloseResponse({
				activeAfterClose: tab({ id: "tab-next" as TabId }),
				activeBeforeClose,
				closingActiveTab: false,
			}),
		).toBe(true);
	});
});

// Each case leaves the fixture tab for `next`: by activating `next`, or by
// closing the fixture tab with `next` as the tab the main process activates in
// its place.
const leavingActiveTab = [
	{
		leaveFor: async (next: BrowseTabState | undefined, api: Partial<BuckyApi> = {}) => {
			const mockApi = setup(next ? [next] : [], api);
			activateTabFromStrip(next ?? secondTab({ bucket: undefined, connectionId: undefined }));
			await nextTick();
			return mockApi;
		},
		name: "tab activation",
	},
	{
		leaveFor: async (next: BrowseTabState | undefined, api: Partial<BuckyApi> = {}) => {
			const mockApi = setup(next ? [next] : [], {
				closeTab: vi.fn<BuckyApi["closeTab"]>(async () => ({
					...makeState(),
					activeTabId: next?.id,
					tabs: next ? [next] : [],
				})),
				...api,
			});
			await closeTab(activeTab());
			return mockApi;
		},
		name: "active tab close",
	},
];

describe("leaving the active tab", () => {
	it.each(leavingActiveTab)(
		"$name clears detail state and resets to the empty shell without a connection",
		async ({ leaveFor }) => {
			const api = await leaveFor(undefined);

			expect(readTabDetailState()).toEqual(CLEARED_TAB_DETAIL_STATE);
			expect(bucketListStore.state.buckets).toEqual([]);
			expect(api.listBuckets).not.toHaveBeenCalled();
			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(getObjectPage()).toEqual({
				fullyLoaded: false,
				isTruncated: false,
				loading: false,
				rows: [],
				status: "Choose a connection.",
			});
		},
	);

	it.each(leavingActiveTab)(
		"$name loads buckets and shows a connection shell when the target has no bucket",
		async ({ leaveFor }) => {
			const discovery = Promise.withResolvers<BucketSummary[]>();
			const discovered: BucketSummary[] = [{ name: "discovered", status: "verified", manuallyPinned: false }];
			const api = await leaveFor(secondTab({ bucket: undefined }), {
				listBuckets: vi.fn<BuckyApi["listBuckets"]>(() => discovery.promise),
			});

			expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(connectionId);
			expect(bucketListStore.state.buckets).toEqual(listedBuckets);
			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(getObjectPage()).toEqual({
				fullyLoaded: false,
				isTruncated: false,
				loading: false,
				rows: [],
				status: "Choose a bucket.",
			});

			discovery.resolve(discovered);
			await vi.waitFor(() => expect(bucketListStore.state.buckets).toEqual(discovered));
		},
	);
});

describe("activating a tab", () => {
	it("loads buckets and the prefix of a target that has a bucket, restoring its selection", async () => {
		const listing = Promise.withResolvers<ListPrefixResult>();
		const target = secondTab({ prefix: "logs/", selectedKeys: ["manifest.json"] });
		const api = setup([target], { listPrefix: vi.fn<ListPrefix>(() => listing.promise) });

		activateTabFromStrip(target);
		await vi.waitFor(() => expect(api.listPrefix).toHaveBeenCalled());

		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(connectionId);
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId, bucket: "example-backups", prefix: "logs/" }),
		);
		expect(getObjectPage()).toEqual({
			fullyLoaded: false,
			isTruncated: false,
			loading: true,
			rows: [],
			status: "Loading prefix.",
		});

		listing.resolve(prefixResult("logs/"));
		await nextTick();

		expect(api.updateTab).toHaveBeenLastCalledWith({
			...target,
			loaded: true,
			selectedKeys: ["manifest.json"],
			selectedRowIds: ["object:manifest.json"],
		});
	});

	it("keeps normal refresh selection semantics for tabs loaded in this session", async () => {
		const target = secondTab({ loaded: true, selectedKeys: ["manifest.json"] });
		const api = setup([target], { listPrefix: vi.fn<ListPrefix>(async () => prefixResult("")) });

		activateTabFromStrip(target);
		await nextTick();

		expect(api.updateTab).toHaveBeenLastCalledWith({ ...target, selectedKeys: [], selectedRowIds: [] });
	});

	it("reports a stale activation when the tab moves on while its prefix loads", async () => {
		const listing = Promise.withResolvers<ListPrefixResult>();
		const target = secondTab({ prefix: "logs/" });
		const api = setup([target], { listPrefix: vi.fn<ListPrefix>(() => listing.promise) });

		activateTabFromStrip(target);
		await vi.waitFor(() => expect(api.listPrefix).toHaveBeenCalled());
		const moved = makeState();
		moved.tabs = [activeTab(), { ...target, prefix: "elsewhere/" }];
		moved.activeTabId = target.id;
		setRendererSnapshot(makeSnapshot(moved));
		listing.resolve(prefixResult("logs/"));
		await nextTick();

		expect(getObjectPage().status).toBe("Tab activation changed. Select the tab again to load it.");
	});

	it("clears a bucket pending marker before awaiting superseding tab persistence", async () => {
		const persistence = Promise.withResolvers<AppState>();
		const target = secondTab({ prefix: "archive/" });
		setup([target], { updateTab: vi.fn<BuckyApi["updateTab"]>(() => persistence.promise) });
		setOpeningBucket({ bucket: "reports", connectionId, tabId });

		activateTabFromStrip(target);

		expect(appUiStore.state.openingBucket).toBeUndefined();

		persistence.reject(new Error("Stopped after supersession assertion."));
		await nextTick();
	});
});

describe("closing the active tab", () => {
	it("loads buckets and refreshes the prefix of the next tab over the rows already listed", async () => {
		const listing = Promise.withResolvers<ListPrefixResult>();
		const next = secondTab({ prefix: "logs/", selectedKeys: ["manifest.json"] });
		const api = setup([next], { listPrefix: vi.fn<ListPrefix>(() => listing.promise) });

		const close = closeTab(activeTab());
		await vi.waitFor(() => expect(api.listPrefix).toHaveBeenCalled());

		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(connectionId);
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId, bucket: "example-backups", prefix: "logs/" }),
		);
		expect(getObjectPage()).toEqual({ ...loadedPage, loading: true, status: "Refreshing objects." });

		listing.resolve(prefixResult("logs/"));
		await close;

		expect(api.updateTab).toHaveBeenLastCalledWith({ ...next, loaded: true, selectedKeys: [], selectedRowIds: [] });
	});
});

/** Starts a session on the fixture tab with `tabs` open beside it, an object of that tab inspected and a listing loaded. */
function setup(tabs: BrowseTabState[], api: Partial<BuckyApi> = {}): BuckyApi {
	const state = makeState();
	state.tabs = [...state.tabs, ...tabs];
	const snapshot = makeSnapshot(state);
	setRendererSnapshot(snapshot);
	setBuckets(listedBuckets);
	setObjectPage(loadedPage);
	seedTabDetailState();
	return installMockApi(snapshot, api);
}

function activeTab(): BrowseTabState {
	return makeState().tabs[0]!;
}

function secondTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return tab({ id: "tab_second" as TabId, ...patch });
}

function prefixResult(prefix: string): ListPrefixResult {
	return {
		bucket: "example-backups",
		prefix,
		rows: [row],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	};
}

function appState(active: BrowseTabState): AppState {
	return { ...makeState(), activeTabId: active.id, tabs: [active] };
}

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		bucket: "example-backups",
		connectionId,
		filterText: "",
		id: tabId,
		loaded: false,
		prefix: "",
		selectedKeys: [],
		...patch,
	};
}
