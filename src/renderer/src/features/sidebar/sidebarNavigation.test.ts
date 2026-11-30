/* @vitest-environment happy-dom */
import type { MouseEvent } from "react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
	AppState,
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	ListPrefixResult,
	TabId,
} from "../../../../shared/types.js";
import {
	beginBucketListRequest,
	beginDirectJumpRequest,
	beginLoadAllRequest,
	beginPageListRequest,
	beginTabActivationRequest,
	isCurrentBucketListRequest,
	isCurrentDirectJumpRequest,
	isCurrentLoadAllRequest,
	isCurrentPageListRequest,
	isCurrentTabActivationRequest,
} from "../../app/request-guards/requestGuards.js";
import { appUiStore } from "../../state/appUiStore.js";
import { bucketListStore, setBuckets } from "../../state/bucketListStore.js";
import { contextMenuStore } from "../../state/contextMenuStore.js";
import { getObjectPage, objectPageStore, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { getRendererActiveTab, getRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import {
	CLEARED_TAB_DETAIL_STATE,
	readTabDetailState,
	seedTabDetailState,
} from "../listing/cleanup/tabDetailStateTestFixtures.js";
import { STALE_TAB_ACTIVATION_STATUS } from "../tabs/tabLifecycle.js";
import {
	bucketNewTabFailedObjectPage,
	bucketRootTabForSelection,
	bucketSelectionRetryStatus,
	chooseBucket,
	connectionShellTabForSelection,
	newBucketRootTab,
	openBucketContextMenu,
	openBucketFromAuxClick,
	openBucketInNewTab,
	openingBucketNewTabObjectPage,
	selectConnection,
} from "./sidebarNavigation.js";

type UpdateTab = BuckyApi["updateTab"];
type ListPrefix = BuckyApi["listPrefix"];
type ListBuckets = BuckyApi["listBuckets"];

const archiveConnectionId = "connection-archive" as ConnectionId;
const latestConnectionId = "connection-latest" as ConnectionId;
const initialBuckets: BucketSummary[] = [{ name: "example-backups", status: "verified", manuallyPinned: false }];

const ALL_CURRENT = { bucketList: true, directJump: true, loadAll: true, pageList: true, tabActivation: true };
const LISTING_REQUESTS_STALE = { ...ALL_CURRENT, directJump: false, loadAll: false, pageList: false };

interface SelectionVariant {
	acceptedLatestActiveTab: (target: string) => BrowseTabState;
	/** The page status a selection shows once its response is accepted. */
	acceptedStatus: string;
	appliedTarget: () => string | undefined;
	/** The api call that loads what the selection leads to. */
	completion: (api: BuckyApi) => ListBuckets | ListPrefix;
	completionArgs: (target: string) => unknown[];
	failureStatus: string;
	first: string;
	latest: string;
	matchesTarget: (tab: BrowseTabState, target: string) => boolean;
	missingTargetState: () => AppState;
	name: string;
	pending: () => string | undefined;
	pendingPage: Partial<ObjectPageState>;
	select: (target: string) => Promise<void>;
	settledState: (target: string) => AppState;
	/** The page status once everything the selection started has finished. */
	settledStatus: string;
	staleLatestActiveTab: () => BrowseTabState;
	staleStatus: string;
}

const connectionVariant: SelectionVariant = {
	acceptedLatestActiveTab: (target) => connectionShell(target as ConnectionId),
	acceptedStatus: "Choose a bucket.",
	appliedTarget: () => getRendererActiveTab()?.connectionId,
	completion: (api) => api.listBuckets,
	completionArgs: (target) => [target],
	failureStatus: "Connection switch failed: State store unavailable.",
	first: archiveConnectionId,
	latest: latestConnectionId,
	matchesTarget: (tab, target) => tab.connectionId === target,
	missingTargetState: () => appState([activeTab()]),
	name: "connection selection",
	pending: () => appUiStore.state.switchingConnectionId,
	pendingPage: { loading: false, status: "Ready." },
	select: (target) => selectConnection(target as ConnectionId),
	settledState: (target) => appState([connectionShell(target as ConnectionId)]),
	settledStatus: "Choose a bucket.",
	staleLatestActiveTab: () => activeTab({ prefix: "other/" }),
	staleStatus: "Connection selection changed. Select the connection again to open it.",
};

const bucketVariant: SelectionVariant = {
	acceptedLatestActiveTab: (target) => activeTab({ bucket: target, prefix: "" }),
	acceptedStatus: "Loading prefix.",
	appliedTarget: () => getRendererActiveTab()?.bucket,
	completion: (api) => api.listPrefix,
	completionArgs: (target) => [expect.objectContaining({ connectionId, bucket: target, prefix: "" })],
	failureStatus: "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
	first: "reports",
	latest: "logs",
	matchesTarget: (tab, target) => tab.bucket === target,
	missingTargetState: () => appState([activeTab({ id: "tab-other" as TabId })]),
	name: "bucket selection",
	pending: () => appUiStore.state.openingBucket?.bucket,
	pendingPage: { loading: true, status: "Opening bucket." },
	select: (target) => chooseBucket(target),
	settledState: (target) => appState([activeTab({ bucket: target, prefix: "" })]),
	settledStatus: "End of prefix.",
	staleLatestActiveTab: () => activeTab({ bucket: "other-bucket" }),
	staleStatus: "Bucket selection changed. Select the bucket again to open it.",
};

const selectionVariants = [connectionVariant, bucketVariant];

// The selection source is captured from the active tab when the action runs,
// so the tab has to move while `updateTab` is in flight for the response to
// meet a different tab: this `updateTab` moves the active tab to `next` before
// it answers.
function tabMovingDuringPersistence(next: BrowseTabState) {
	const movedState = appState([next]);
	return {
		movedState,
		updateTab: vi.fn<UpdateTab>(async (nextTab) => {
			setRendererSnapshot(makeSnapshot(movedState));
			return appState([nextTab]);
		}),
	};
}

describe("selecting a connection", () => {
	it("keeps the current connection and its complete browser state unchanged", async () => {
		const { api, initialState } = setup();
		const competing = beginCompetingRequests();

		await selectConnection(connectionId);

		expect(competing()).toEqual(ALL_CURRENT);
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(getObjectPage().status).toBe("Ready.");
		expect(bucketListStore.state.buckets).toEqual(initialBuckets);
		expect(appUiStore.state.switchingConnectionId).toBeUndefined();
	});

	it("selects a connection, clears sidebar state, and loads its buckets", async () => {
		const discovery = Promise.withResolvers<BucketSummary[]>();
		const discovered: BucketSummary[] = [{ name: "archive", status: "verified", manuallyPinned: false }];
		const { api } = setup({ listBuckets: vi.fn<ListBuckets>(() => discovery.promise) });
		const competing = beginCompetingRequests();

		const selection = selectConnection(archiveConnectionId);

		expect(competing()).toEqual({ ...LISTING_REQUESTS_STALE, bucketList: false, tabActivation: false });
		await vi.waitFor(() => expect(api.listBuckets).toHaveBeenCalled());
		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				connectionId: archiveConnectionId,
				bucket: undefined,
				prefix: "",
				selectedKeys: [],
				selectedRowIds: [],
				loaded: false,
			}),
		);
		expect(getRendererSnapshot()?.state).toBe(lastPersistedState(api));
		expect(readTabDetailState()).toEqual(CLEARED_TAB_DETAIL_STATE);
		expect(bucketListStore.state.buckets).toEqual([]);
		expect(getObjectPage().status).toBe("Choose a bucket.");
		expect(appUiStore.state.switchingConnectionId).toBeUndefined();
		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(archiveConnectionId);

		discovery.resolve(discovered);
		await selection;

		expect(bucketListStore.state.buckets).toEqual(discovered);
	});
});

describe("choosing a bucket", () => {
	it("chooses a bucket, clears sidebar state, and refreshes the persisted returned tab", async () => {
		const listing = Promise.withResolvers<ListPrefixResult>();
		const returnedTab = activeTab({ bucket: "reports", prefix: "", filterText: "from-returned-state" });
		const { api } = setup({
			listPrefix: vi.fn<ListPrefix>(() => listing.promise),
			updateTab: vi.fn<UpdateTab>(async () => appState([returnedTab])),
		});
		const competing = beginCompetingRequests();
		const onAccepted = vi.fn<() => void>();

		const selection = chooseBucket("reports", { onAccepted });

		expect(competing()).toEqual({ ...LISTING_REQUESTS_STALE, tabActivation: false });
		await vi.waitFor(() => expect(api.listPrefix).toHaveBeenCalled());
		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				bucket: "reports",
				prefix: "",
				selectedKeys: [],
				selectedRowIds: [],
				loaded: false,
			}),
		);
		expect(getRendererSnapshot()?.state).toBe(lastPersistedState(api));
		expect(readTabDetailState()).toEqual(CLEARED_TAB_DETAIL_STATE);
		expect(onAccepted).toHaveBeenCalledOnce();
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId, bucket: "reports", prefix: "" }),
		);
		expect(getObjectPage()).toEqual({
			rows: [],
			isTruncated: false,
			loading: true,
			status: "Loading prefix.",
			fullyLoaded: false,
		});
		expect(appUiStore.state.openingBucket).toBeUndefined();
		expect(competing().bucketList).toBe(true);

		listing.resolve(prefixResult("reports"));
		await selection;

		expect(api.updateTab).toHaveBeenLastCalledWith(
			expect.objectContaining({
				bucket: "reports",
				prefix: "",
				filterText: "",
				selectedKeys: [],
				loaded: true,
			}),
		);
	});

	it("does not choose buckets without an active bucket-selection source", async () => {
		const { api } = setup({}, []);
		const competing = beginCompetingRequests();

		await chooseBucket("reports");

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(competing()).toEqual(ALL_CURRENT);
	});

	it("clears its exact pending target after an external activation supersedes persistence", async () => {
		const persistence = Promise.withResolvers<AppState>();
		const { api, initialState } = setup({ updateTab: vi.fn<UpdateTab>(() => persistence.promise) });

		const selection = chooseBucket("reports");
		expect(appUiStore.state.openingBucket?.bucket).toBe("reports");
		beginTabActivationRequest();

		persistence.resolve(appState([activeTab({ bucket: "reports", prefix: "" })]));
		await selection;

		expect(appUiStore.state.openingBucket).toBeUndefined();
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(api.listPrefix).not.toHaveBeenCalled();
	});

	it("offers a retry only for the statuses a failed or superseded selection leaves", () => {
		expect(bucketSelectionRetryStatus(bucketVariant.failureStatus)).toBe(bucketVariant.failureStatus);
		expect(bucketSelectionRetryStatus(bucketVariant.staleStatus)).toBe(bucketVariant.staleStatus);
		expect(bucketSelectionRetryStatus("Ready.")).toBeUndefined();
	});
});

describe("sidebar selection response handling", () => {
	it.each(selectionVariants)("records $name update failures", async (variant) => {
		const { api, initialState } = setup({
			updateTab: vi.fn<UpdateTab>(async () => {
				throw new Error("State store unavailable.");
			}),
		});

		await variant.select(variant.first);

		expect(getObjectPage().status).toBe(variant.failureStatus);
		expect(getObjectPage().loading).toBe(false);
		expect(variant.completion(api)).not.toHaveBeenCalled();
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(variant.pending()).toBeUndefined();
	});

	it.each(selectionVariants)("suppresses stale $name responses", async (variant) => {
		const { movedState, updateTab } = tabMovingDuringPersistence(variant.staleLatestActiveTab());
		const { api } = setup({ updateTab });

		await variant.select(variant.first);

		expect(getObjectPage().status).toBe(variant.staleStatus);
		expect(variant.completion(api)).not.toHaveBeenCalled();
		expect(getRendererSnapshot()?.state).toBe(movedState);
		expect(variant.pending()).toBeUndefined();
	});

	it.each(selectionVariants)(
		"accepts the selected $name target when its snapshot arrives before persistence resolves",
		async (variant) => {
			const { updateTab } = tabMovingDuringPersistence(variant.acceptedLatestActiveTab(variant.first));
			const { api, statuses } = setup({ updateTab });

			await variant.select(variant.first);

			expect(getRendererSnapshot()?.state).toBe(lastPersistedState(api));
			expect(variant.completion(api)).toHaveBeenCalledExactlyOnceWith(...variant.completionArgs(variant.first));
			expect(statuses).toContain(variant.acceptedStatus);
			expect(getObjectPage().status).toBe(variant.settledStatus);
			expect(variant.pending()).toBeUndefined();
		},
	);

	it.each(selectionVariants)("suppresses $name responses missing the selected target", async (variant) => {
		const { api, initialState } = setup({
			updateTab: vi.fn<UpdateTab>(async () => variant.missingTargetState()),
		});
		const detailState = readTabDetailState();

		await variant.select(variant.first);

		expect(getObjectPage().status).toBe(variant.staleStatus);
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(readTabDetailState()).toEqual(detailState);
		expect(bucketListStore.state.buckets).toEqual(initialBuckets);
		expect(variant.completion(api)).not.toHaveBeenCalled();
		expect(variant.pending()).toBeUndefined();
	});

	it.each(selectionVariants)("applies only the latest rapid $name regardless of completion order", async (variant) => {
		const first = Promise.withResolvers<AppState>();
		const second = Promise.withResolvers<AppState>();
		const { api, initialState } = setup({
			updateTab: vi.fn<UpdateTab>((tab) =>
				variant.matchesTarget(tab, variant.first) ? first.promise : second.promise,
			),
		});

		const firstSelection = variant.select(variant.first);
		expect(variant.pending()).toBe(variant.first);
		expect(getObjectPage()).toMatchObject(variant.pendingPage);
		const latestSelection = variant.select(variant.latest);
		expect(variant.pending()).toBe(variant.latest);

		first.resolve(variant.settledState(variant.first));
		await firstSelection;
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(variant.completion(api)).not.toHaveBeenCalled();
		expect(variant.pending()).toBe(variant.latest);

		second.resolve(variant.settledState(variant.latest));
		await latestSelection;

		expect(getRendererSnapshot()?.state).toBe(await second.promise);
		expect(variant.appliedTarget()).toBe(variant.latest);
		expect(variant.completion(api)).toHaveBeenCalledExactlyOnceWith(...variant.completionArgs(variant.latest));
		expect(variant.pending()).toBeUndefined();
	});

	it.each(selectionVariants)(
		"keeps the latest $name when it completes before the superseded selection",
		async (variant) => {
			const first = Promise.withResolvers<AppState>();
			const second = Promise.withResolvers<AppState>();
			const { api } = setup({
				updateTab: vi.fn<UpdateTab>((tab) =>
					variant.matchesTarget(tab, variant.first) ? first.promise : second.promise,
				),
			});

			const firstSelection = variant.select(variant.first);
			const latestSelection = variant.select(variant.latest);
			second.resolve(variant.settledState(variant.latest));
			await latestSelection;

			expect(getRendererSnapshot()?.state).toBe(await second.promise);
			expect(variant.completion(api)).toHaveBeenCalledExactlyOnceWith(...variant.completionArgs(variant.latest));

			first.resolve(variant.settledState(variant.first));
			await firstSelection;

			expect(getRendererSnapshot()?.state).toBe(await second.promise);
			expect(variant.appliedTarget()).toBe(variant.latest);
			expect(variant.completion(api)).toHaveBeenCalledOnce();
			expect(variant.pending()).toBeUndefined();
		},
	);

	it.each(selectionVariants)(
		"ignores a superseded $name failure without replacing the latest status",
		async (variant) => {
			const first = Promise.withResolvers<AppState>();
			const second = Promise.withResolvers<AppState>();
			const { api, statuses } = setup({
				updateTab: vi.fn<UpdateTab>((tab) =>
					variant.matchesTarget(tab, variant.first) ? first.promise : second.promise,
				),
			});

			const firstSelection = variant.select(variant.first);
			const latestSelection = variant.select(variant.latest);
			first.reject(new Error("Obsolete persistence failure."));
			await firstSelection;

			expect(getObjectPage().status).toBe(variant.pendingPage.status);
			expect(variant.pending()).toBe(variant.latest);

			second.resolve(variant.settledState(variant.latest));
			await latestSelection;

			expect(statuses).toContain(variant.acceptedStatus);
			expect(getObjectPage().status).toBe(variant.settledStatus);
			expect(variant.completion(api)).toHaveBeenCalledWith(...variant.completionArgs(variant.latest));
			expect(variant.pending()).toBeUndefined();
		},
	);
});

describe("opening a bucket in a new tab", () => {
	it("opens buckets in new tabs, applies returned state, clears sidebar state, and refreshes", async () => {
		const listing = Promise.withResolvers<ListPrefixResult>();
		const { api } = setup({ listPrefix: vi.fn<ListPrefix>(() => listing.promise) });
		const competing = beginCompetingRequests();

		const opening = openBucketInNewTab("logs");

		expect(competing()).toEqual({ ...LISTING_REQUESTS_STALE, tabActivation: false });
		await vi.waitFor(() => expect(api.listPrefix).toHaveBeenCalled());
		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				connectionId,
				bucket: "logs",
				prefix: "",
				filterText: "",
				selectedKeys: [],
				selectedRowIds: [],
				loaded: false,
			}),
		);
		const target = vi.mocked(api.updateTab).mock.calls[0]![0];
		expect(target.id).not.toBe(tabId);
		expect(getRendererSnapshot()?.state).toBe(lastPersistedState(api));
		expect(getRendererActiveTab()).toEqual(target);
		expect(readTabDetailState()).toEqual(CLEARED_TAB_DETAIL_STATE);
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId, bucket: "logs", prefix: "" }),
		);
		expect(getObjectPage()).toMatchObject({
			loading: true,
			rows: [],
			status: "Loading prefix.",
		});

		listing.resolve(prefixResult("logs"));
		await opening;
	});

	it("accepts the new target when its snapshot arrives before persistence resolves", async () => {
		const { api, statuses } = setup({
			updateTab: vi.fn<UpdateTab>(async (nextTab) => {
				const state = appState([activeTab(), nextTab], nextTab.id);
				setRendererSnapshot(makeSnapshot(appState([activeTab(), nextTab], nextTab.id)));
				return state;
			}),
		});

		await openBucketInNewTab("logs");

		const target = vi.mocked(api.updateTab).mock.calls[0]![0];
		expect(getRendererSnapshot()?.state).toBe(lastPersistedState(api));
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId: target.connectionId, bucket: target.bucket, prefix: target.prefix }),
		);
		expect(statuses).toContain("Loading prefix.");
	});

	it("announces persistence before activating the new target", async () => {
		const pending = Promise.withResolvers<AppState>();
		const { api, initialState } = setup({ updateTab: vi.fn<UpdateTab>(() => pending.promise) });

		const opening = openBucketInNewTab("logs");

		expect(getObjectPage().status).toBe("Opening s3://logs/ in a new tab.");
		expect(getRendererSnapshot()?.state).toBe(initialState);

		const target = vi.mocked(api.updateTab).mock.calls[0]![0];
		pending.resolve(appState([activeTab(), target], target.id));
		await opening;
	});

	it("ignores new-tab opens without an active connection source", async () => {
		const { api } = setup({}, []);
		const competing = beginCompetingRequests();

		await openBucketInNewTab("logs");

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(competing()).toEqual(ALL_CURRENT);
		expect(api.listPrefix).not.toHaveBeenCalled();
	});

	it("records new-tab update failures", async () => {
		const { api, initialState } = setup({
			updateTab: vi.fn<UpdateTab>(async () => {
				throw new Error("State store unavailable.");
			}),
		});
		const detailState = readTabDetailState();

		await openBucketInNewTab("logs");

		expect(getObjectPage().status).toBe("Open bucket in new tab failed: State store unavailable.");
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(readTabDetailState()).toEqual(detailState);
		expect(api.listPrefix).not.toHaveBeenCalled();
	});

	it("suppresses stale new-tab activations", async () => {
		// The source is captured from the active tab when the open runs, so the tab
		// has to move while `updateTab` is in flight for the activation to go stale.
		const movedState = appState([activeTab({ id: "tab-other" as TabId })]);
		const { api } = setup({
			updateTab: vi.fn<UpdateTab>(async (nextTab) => {
				setRendererSnapshot(makeSnapshot(movedState));
				return appState([activeTab(), nextTab], nextTab.id);
			}),
		});
		const detailState = readTabDetailState();

		await openBucketInNewTab("logs");

		expect(getObjectPage()).toEqual({ ...objectPage(), loading: false, status: STALE_TAB_ACTIVATION_STATUS });
		expect(getRendererSnapshot()?.state).toBe(movedState);
		expect(readTabDetailState()).toEqual(detailState);
		expect(api.listPrefix).not.toHaveBeenCalled();
	});

	it("ignores a superseded new-tab failure without replacing the latest pending status", async () => {
		const first = Promise.withResolvers<AppState>();
		const second = Promise.withResolvers<AppState>();
		const updateTab = vi
			.fn<UpdateTab>(async (tab) => appState([activeTab(), tab], tab.id))
			.mockImplementationOnce(() => first.promise)
			.mockImplementationOnce(() => second.promise);
		const { api, initialState } = setup({ updateTab });

		const obsoleteOpen = openBucketInNewTab("logs");
		const latestOpen = openBucketInNewTab("archive");
		first.reject(new Error("Obsolete persistence failure."));
		await obsoleteOpen;

		expect(getObjectPage().status).toBe("Opening s3://archive/ in a new tab.");
		expect(getRendererSnapshot()?.state).toBe(initialState);

		const latestTarget = updateTab.mock.calls[1]![0];
		second.resolve(appState([activeTab(), updateTab.mock.calls[0]![0], latestTarget], latestTarget.id));
		await latestOpen;

		expect(getRendererActiveTab()?.id).toBe(latestTarget.id);
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId, bucket: "archive", prefix: "" }),
		);
	});

	it("keeps the latest new-tab target when it resolves before an older open", async () => {
		const first = Promise.withResolvers<AppState>();
		const second = Promise.withResolvers<AppState>();
		const updateTab = vi
			.fn<UpdateTab>(async (tab) => appState([activeTab(), tab], tab.id))
			.mockImplementationOnce(() => first.promise)
			.mockImplementationOnce(() => second.promise);
		const { api } = setup({ updateTab });

		const obsoleteOpen = openBucketInNewTab("logs");
		const latestOpen = openBucketInNewTab("archive");
		const obsoleteTarget = updateTab.mock.calls[0]![0];
		const latestTarget = updateTab.mock.calls[1]![0];
		second.resolve(appState([activeTab(), obsoleteTarget, latestTarget], latestTarget.id));
		await latestOpen;

		first.resolve(appState([activeTab(), obsoleteTarget], obsoleteTarget.id));
		await obsoleteOpen;

		expect(getRendererActiveTab()?.id).toBe(latestTarget.id);
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId, bucket: "archive", prefix: "" }),
		);
	});

	it("preserves the current object page while restating new-tab progress", () => {
		const current: ObjectPageState = { ...objectPage(), loading: true, status: "Loading..." };

		expect(openingBucketNewTabObjectPage(current, "logs")).toEqual({
			...current,
			status: "Opening s3://logs/ in a new tab.",
		});
		expect(bucketNewTabFailedObjectPage(current, new Error("State store unavailable."))).toEqual({
			...current,
			status: "Open bucket in new tab failed: State store unavailable.",
		});
	});
});

describe("sidebar bucket pointer actions", () => {
	it("builds bucket context menus only for active connection sources", () => {
		setup();
		const logs: BucketSummary = { name: "logs", status: "verified", manuallyPinned: false };

		openBucketContextMenu(logs, pointerEvent({ clientX: 120, clientY: 260 }));

		expect(contextMenuStore.state.bucketContextMenu).toEqual({
			x: 120,
			y: 260,
			bucket: logs,
			source: { tabId, connectionId },
			triggerId: "logs",
		});

		setRendererSnapshot(makeSnapshot(appState([])));
		openBucketContextMenu({ ...logs, name: "other" }, pointerEvent({ clientX: 120, clientY: 260 }));

		expect(contextMenuStore.state.bucketContextMenu?.bucket).toBe(logs);
	});

	it("falls back to inset coordinates for zero-coordinate bucket context menus", () => {
		setup();

		openBucketContextMenu(initialBuckets[0]!, pointerEvent({ clientX: 0, clientY: 0 }));

		expect(contextMenuStore.state.bucketContextMenu).toMatchObject({ x: 24, y: 24 });
	});

	it("always suppresses context-menu events before opening bucket menus", () => {
		setup({}, []);
		const event = pointerEvent({ clientX: 120, clientY: 260 });
		const focus = vi.spyOn(event.currentTarget as HTMLElement, "focus");

		openBucketContextMenu(initialBuckets[0]!, event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(event.stopPropagation).toHaveBeenCalledOnce();
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
	});

	it("starts new-tab opens from middle-clicks only, and suppresses only the events it handles", async () => {
		const { api } = setup();
		const primary = pointerEvent({ button: 0 });
		const secondary = pointerEvent({ button: 2 });
		const middle = pointerEvent({ button: 1 });

		openBucketFromAuxClick("logs", primary);
		openBucketFromAuxClick("logs", secondary);

		expect(api.updateTab).not.toHaveBeenCalled();
		for (const unhandled of [primary, secondary]) {
			expect(unhandled.preventDefault).not.toHaveBeenCalled();
			expect(unhandled.stopPropagation).not.toHaveBeenCalled();
		}

		openBucketFromAuxClick("logs", middle);

		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ bucket: "logs", prefix: "" }));
		expect(middle.preventDefault).toHaveBeenCalledOnce();
		expect(middle.stopPropagation).toHaveBeenCalledOnce();
		await vi.waitFor(() => expect(getObjectPage().status).toBe("End of prefix."));
	});
});

describe("sidebar navigation tabs", () => {
	it("builds connection and bucket selection tabs with browser state reset", () => {
		const currentTab = {
			...connectionShellTabForSelection(undefined, connectionId),
			bucket: "example-backups",
			prefix: "logs/",
			filterText: "manifest",
			sort: { column: "name", direction: "desc", complete: true } as const,
			selectedKeys: ["logs/manifest.json"],
			selectedRowIds: ["object:logs/manifest.json"],
			loaded: true,
			historyBack: [{ bucket: "example-backups", prefix: "" }],
			historyForward: [{ bucket: "example-backups", prefix: "archive/" }],
		};

		expect(connectionShellTabForSelection(currentTab, archiveConnectionId)).toMatchObject({
			connectionId: archiveConnectionId,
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
		expect(bucketRootTabForSelection(currentTab, "reports")).toMatchObject({
			bucket: "reports",
			prefix: "",
			filterText: "",
			sort: undefined,
			selectedKeys: [],
			selectedRowIds: [],
			loaded: false,
			historyBack: [],
			historyForward: [],
		});
	});

	it("builds a new tab at the bucket root for each new-tab open", () => {
		const nextTab = newBucketRootTab(connectionId, "logs");

		expect(nextTab).toMatchObject({
			connectionId,
			bucket: "logs",
			prefix: "",
			filterText: "",
			selectedKeys: [],
			selectedRowIds: [],
			loaded: false,
			historyBack: [],
			historyForward: [],
		});
		expect(nextTab.id).not.toBe(tabId);
		expect(newBucketRootTab(connectionId, "logs").id).not.toBe(nextTab.id);
	});
});

/**
 * Starts a session with `tabs` open and the first one active, a listing loaded
 * and one of its objects inspected. `statuses` collects every page status the
 * session goes through afterwards.
 */
function setup(api: Partial<BuckyApi> = {}, tabs: BrowseTabState[] = [activeTab()]) {
	const initialState = appState(tabs);
	const snapshot = makeSnapshot(initialState);
	setRendererSnapshot(snapshot);
	setBuckets(initialBuckets);
	setObjectPage(objectPage());
	seedTabDetailState();

	const statuses: string[] = [];
	const subscription = objectPageStore.subscribe(() => {
		const status = getObjectPage().status;
		if (status !== statuses.at(-1)) {
			statuses.push(status);
		}
	});
	onTestFinished(() => subscription.unsubscribe());

	return { api: installMockApi(snapshot, api), initialState, statuses };
}

/**
 * Starts one request of every kind and returns a reader of which of them are
 * still current, to tell what an action invalidated.
 */
function beginCompetingRequests(): () => typeof ALL_CURRENT {
	const directJump = beginDirectJumpRequest();
	const pageList = beginPageListRequest("refresh");
	const loadAll = beginLoadAllRequest(0);
	const bucketList = beginBucketListRequest();
	const tabActivation = beginTabActivationRequest();
	return () => ({
		bucketList: isCurrentBucketListRequest(bucketList),
		directJump: isCurrentDirectJumpRequest(directJump),
		loadAll: isCurrentLoadAllRequest(loadAll),
		pageList: isCurrentPageListRequest(pageList),
		tabActivation: isCurrentTabActivationRequest(tabActivation),
	});
}

function lastPersistedState(api: BuckyApi): unknown {
	return vi.mocked(api.updateTab).mock.settledResults.at(-1)?.value;
}

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "api/",
		filterText: "schema",
		selectedKeys: ["api/schema.json"],
		selectedRowIds: ["object:api/schema.json"],
		loaded: true,
		historyBack: [{ bucket: "example-backups", prefix: "" }],
		historyForward: [{ bucket: "example-backups", prefix: "archive/" }],
		...overrides,
	};
}

function connectionShell(target: ConnectionId): BrowseTabState {
	return activeTab({
		bucket: undefined,
		connectionId: target,
		filterText: "",
		historyBack: [],
		historyForward: [],
		loaded: false,
		prefix: "",
		selectedKeys: [],
		selectedRowIds: [],
		sort: undefined,
	});
}

function appState(tabs: BrowseTabState[], activeTabId = tabs[0]?.id): AppState {
	return { ...makeState(), activeTabId, tabs };
}

function objectPage(): ObjectPageState {
	return {
		rows: [
			{
				id: "object:api/schema.json",
				type: "object",
				key: "api/schema.json",
				displayName: "schema.json",
			},
		],
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
	};
}

function prefixResult(bucket: string): ListPrefixResult {
	return {
		bucket,
		prefix: "",
		rows: [],
		isTruncated: false,
		loadedCount: 0,
		statusMessage: "End of prefix.",
	};
}

function pointerEvent(patch: Partial<{ button: number; clientX: number; clientY: number }>): MouseEvent {
	return {
		button: 0,
		clientX: 0,
		clientY: 0,
		currentTarget: document.createElement("button"),
		preventDefault: vi.fn<() => void>(),
		stopPropagation: vi.fn<() => void>(),
		...patch,
	} as unknown as MouseEvent;
}
