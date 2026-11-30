/* @vitest-environment happy-dom */
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type {
	AppState,
	BrowseTabState,
	ConnectionId,
	HeadObjectDetails,
	ObjectRow,
	TabId,
} from "../../../../../shared/types.js";
import { resetAppSession } from "../../../state/appSession.js";
import { isContextMenuOpen, showContextMenu } from "../../../state/contextMenuStore.js";
import { downloadDialog } from "../../../state/dialogSourceDialogTestFixtures.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import { resetDialog, setDialog } from "../../../state/dialogStore.js";
import { getInspectorDetails, setInspector } from "../../../state/objectDetailsStore.js";
import { getFocusedRowId, setFocusedRowId } from "../../../state/objectListFocusStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { objectMenu } from "../../menus/contextMenuTestFixtures.js";
import { enqueueTabWrite } from "../view-state/viewState.js";
import {
	type BrowserNavigationInjected,
	type HistoryMouseEvent,
	navigateFromMouseButton,
	navigateHistory,
	navigateUp,
	openFolderInNewTab,
	openRow,
	STALE_PREFIX_NAVIGATION_STATUS,
	suppressNativeHistoryNavigation,
} from "./browserNavigation.js";

type UpdateTab = BuckyApi["updateTab"];

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const inspector: HeadObjectDetails = {
	bucket: "example-backups",
	escapedKey: "configs/manifest.json",
	key: "configs/manifest.json",
	metadata: {},
	s3Uri: "s3://example-backups/configs/manifest.json",
};

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "configs/",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		...overrides,
	};
}

function source(prefix: string): DialogSource {
	return {
		tabId,
		connectionId,
		bucket: "example-backups",
		prefix,
	};
}

function prefixRow(key: string): ObjectRow {
	return {
		id: `prefix:${key}`,
		type: "prefix",
		key,
		displayName: key,
	};
}

function objectRow(key = "configs/manifest.json"): ObjectRow {
	return {
		id: `object:${key}`,
		type: "object",
		key,
		displayName: "manifest.json",
	};
}

function objectPage(): ObjectPageState {
	return {
		rows: [],
		isTruncated: false,
		loading: true,
		status: "Ready.",
		fullyLoaded: false,
	};
}

function stateWithTab(activeTab: BrowseTabState): AppState {
	return { ...makeState(), activeTabId: activeTab.id, tabs: [activeTab] };
}

/**
 * Seeds the stores with `activeTab` (or no active tab) plus a selection to be
 * cleared, and installs an api whose `updateTab` activates the written tab.
 */
function setup(options: { activeTab?: BrowseTabState; updateTab?: UpdateTab } = {}) {
	const activeTab = "activeTab" in options ? options.activeTab : tab();
	const initialState = activeTab ? stateWithTab(activeTab) : { ...makeState(), tabs: [] };
	setRendererSnapshot(makeSnapshot(initialState));
	setObjectPage(objectPage());
	setInspector(inspector);
	setFocusedRowId("object:configs/manifest.json");
	showContextMenu(objectMenu());
	const api = installMockApi(undefined, {
		updateTab: vi.fn<UpdateTab>(options.updateTab ?? (async (written) => stateWithTab(written))),
	});
	const injected = {
		loadBucketsWithVisibleBucket: vi.fn<BrowserNavigationInjected["loadBucketsWithVisibleBucket"]>(
			async () => undefined,
		),
		previewObject: vi.fn<BrowserNavigationInjected["previewObject"]>(async () => undefined),
		refreshPrefix: vi.fn<BrowserNavigationInjected["refreshPrefix"]>(async () => undefined),
	};
	return { api, initialState, injected };
}

function expectSelectionKept(): void {
	expect(getInspectorDetails()).toBe(inspector);
	expect(getFocusedRowId()).toBe("object:configs/manifest.json");
	expect(isContextMenuOpen()).toBe(true);
}

function expectSelectionCleared(): void {
	expect(getInspectorDetails()).toBeUndefined();
	expect(getFocusedRowId()).toBeUndefined();
	expect(isContextMenuOpen()).toBe(false);
}

describe("browser navigation guards", () => {
	it("does not navigate without an active loaded bucket tab", async () => {
		const { api, injected } = setup({ activeTab: undefined });

		await navigateHistory("back", injected);
		await navigateUp(injected);
		await openRow(objectRow(), injected);

		expect(api.updateTab).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(injected.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
		expect(injected.previewObject).not.toHaveBeenCalled();
	});

	it("does not navigate when no history target or parent prefix is available", async () => {
		const { api, injected } = setup({ activeTab: tab({ prefix: "" }) });

		await navigateHistory("back", injected);
		await navigateHistory("forward", injected);
		await navigateUp(injected);

		expect(api.updateTab).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
		expect(injected.previewObject).not.toHaveBeenCalled();
	});

	it("does not navigate when a bucket source cannot be built", async () => {
		const { api, injected } = setup({
			activeTab: tab({
				bucket: undefined,
				historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
			}),
		});

		await navigateHistory("back", injected);
		await navigateUp(injected);
		await openRow(objectRow(), injected);

		expect(api.updateTab).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(injected.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
		expect(injected.previewObject.mock.calls).toEqual([["configs/manifest.json"]]);
	});

	it("does not navigate when navigation persistence is not current", async () => {
		const { initialState, injected } = setup({
			activeTab: tab({ prefix: "configs/database/" }),
			updateTab: async () => stateWithTab(tab({ prefix: "archive/" })),
		});

		await navigateUp(injected);

		expect(getRendererSnapshot()?.state).toBe(initialState);
		expectSelectionKept();
		expect(injected.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
		expect(injected.previewObject).not.toHaveBeenCalled();
		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_PREFIX_NAVIGATION_STATUS,
		});
	});
});

describe("browser history navigation", () => {
	it("navigates same-bucket history without visible-bucket loading", async () => {
		const { api, injected } = setup({
			activeTab: tab({
				prefix: "",
				historyBack: [],
				historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
			}),
		});

		await navigateHistory("forward", injected);

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				prefix: "configs/",
				historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
				historyForward: [],
			}),
		);
		expectSelectionCleared();
		expect(injected.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
		expect(injected.refreshPrefix).toHaveBeenCalledWith(
			expect.objectContaining({ bucket: "example-backups", prefix: "configs/" }),
			{
				source: source("configs/"),
				staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
			},
		);
	});

	it("navigates history across buckets and loads the visible target bucket", async () => {
		const { api, injected } = setup({
			activeTab: tab({
				bucket: "example-backups",
				prefix: "configs/",
				historyBack: [{ connectionId, bucket: "reports", prefix: "archive/" }],
				historyForward: [],
			}),
		});

		await navigateHistory("back", injected);

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				bucket: "reports",
				prefix: "archive/",
				historyBack: [],
				historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
			}),
		);
		expectSelectionCleared();
		expect(injected.loadBucketsWithVisibleBucket).toHaveBeenCalledWith(connectionId, "reports", "unverified", {
			source: { tabId, connectionId },
		});
		expect(injected.refreshPrefix).toHaveBeenCalledWith(
			expect.objectContaining({ bucket: "reports", prefix: "archive/" }),
			{
				source: { ...source("archive/"), bucket: "reports" },
				staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
			},
		);
	});
});

describe("browser parent navigation", () => {
	it("navigates to the parent prefix after persisting tab state", async () => {
		const { api, injected } = setup({
			activeTab: tab({
				prefix: "configs/database/",
				selectedKeys: ["configs/database/manifest.json"],
				selectedRowIds: ["object:configs/database/manifest.json"],
			}),
		});

		await navigateUp(injected);

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				prefix: "configs/",
				sort: undefined,
				selectedKeys: [],
				selectedRowIds: [],
				loaded: false,
				historyBack: [
					expect.objectContaining({
						bucket: "example-backups",
						prefix: "configs/database/",
					}),
				],
				historyForward: [],
			}),
		);
		expectSelectionCleared();
		expect(injected.refreshPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" }), {
			source: source("configs/"),
			staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
		});
	});
});

describe("browser row opening", () => {
	it("opens prefix rows through navigation and object rows through preview loading", async () => {
		const { api, injected } = setup({ activeTab: tab({ prefix: "" }) });

		await openRow(prefixRow("configs/"), injected);
		expectSelectionCleared();
		await openRow(objectRow("configs/manifest.json"), injected);

		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/", loaded: false }));
		expect(api.updateTab).toHaveBeenCalledTimes(1);
		expect(injected.refreshPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" }), {
			source: source("configs/"),
			staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
		});
		expect(injected.refreshPrefix).toHaveBeenCalledTimes(1);
		expect(injected.previewObject).toHaveBeenCalledWith("configs/manifest.json");
	});

	it("opens prefix rows in fresh tabs without carrying the source view state", async () => {
		const currentTab = tab({
			prefix: "",
			filterText: "config",
			selectedKeys: ["manifest.json"],
			selectedRowIds: ["object:manifest.json"],
			historyBack: [{ connectionId, bucket: "archive", prefix: "old/" }],
		});
		const { api, injected } = setup({ activeTab: currentTab });

		await openFolderInNewTab(prefixRow("configs/"), injected);

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				bucket: "example-backups",
				connectionId,
				filterText: "",
				historyBack: [],
				historyForward: [],
				loaded: false,
				prefix: "configs/",
				selectedKeys: [],
				selectedRowIds: [],
			}),
		);
		const target = vi.mocked(api.updateTab).mock.calls[0]?.[0];
		expect(target?.id).not.toBe(currentTab.id);
		expect(injected.refreshPrefix).toHaveBeenCalledWith(target, {
			source: expect.objectContaining({ prefix: "configs/" }),
			staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
		});
		expectSelectionCleared();
	});

	it("ignores new-tab requests for object rows", async () => {
		const { api, injected } = setup();

		await openFolderInNewTab(objectRow(), injected);

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
		expectSelectionKept();
	});
});

describe("browser navigation persistence", () => {
	it("waits for earlier tab writes before persisting the navigation", async () => {
		const { api, injected } = setup({ activeTab: tab({ prefix: "" }) });
		const selection = Promise.withResolvers<void>();
		void enqueueTabWrite(() => selection.promise);

		const navigated = openRow(prefixRow("configs/"), injected);
		await Promise.resolve();
		expect(api.updateTab).not.toHaveBeenCalled();

		selection.resolve();
		await navigated;

		const target = vi.mocked(api.updateTab).mock.calls[0]?.[0];
		expect(target).toMatchObject({ id: tabId, prefix: "configs/", loaded: false });
		expect(getRendererSnapshot()?.state).toEqual(stateWithTab(target!));
		expect(getObjectPage()).toEqual({
			rows: [],
			isTruncated: false,
			loading: true,
			status: "Loading prefix.",
			transition: "navigation",
			fullyLoaded: false,
		});
	});

	it("reports a stale navigation when the active tab changed while it waited", async () => {
		const { api, injected } = setup({ activeTab: tab({ prefix: "" }) });
		const earlier = Promise.withResolvers<void>();
		void enqueueTabWrite(() => earlier.promise);

		const navigated = openRow(prefixRow("configs/"), injected);
		const movedState = stateWithTab(tab({ prefix: "archive/" }));
		setRendererSnapshot(makeSnapshot(movedState));
		earlier.resolve();
		await navigated;

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getRendererSnapshot()?.state).toBe(movedState);
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_PREFIX_NAVIGATION_STATUS,
		});
	});

	it("labels still-active navigation failures", async () => {
		const { initialState, injected } = setup({
			activeTab: tab({ prefix: "" }),
			updateTab: async () => {
				throw new Error("State store unavailable.");
			},
		});

		await openRow(prefixRow("configs/"), injected);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Navigation update failed: State store unavailable.",
		});

		await openFolderInNewTab(prefixRow("configs/"), injected);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Open folder in new tab failed: State store unavailable.",
		});

		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
		expectSelectionKept();
	});

	it("reports a failed navigation as stale when the active tab changed meanwhile", async () => {
		const { injected } = setup({
			activeTab: tab({ prefix: "" }),
			updateTab: async () => {
				setRendererSnapshot(makeSnapshot(stateWithTab(tab({ prefix: "archive/" }))));
				throw new Error("State store unavailable.");
			},
		});

		await openRow(prefixRow("configs/"), injected);

		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_PREFIX_NAVIGATION_STATUS,
		});
		expect(injected.refreshPrefix).not.toHaveBeenCalled();
	});
});

describe("browser history mouse navigation", () => {
	type Navigate = Parameters<typeof navigateFromMouseButton>[1];

	function mouseEvent({
		button,
		onPreventDefault,
		timeStamp = 0,
	}: {
		button: number;
		onPreventDefault?: () => void;
		timeStamp?: number;
	}): HistoryMouseEvent {
		return {
			button,
			timeStamp,
			preventDefault: vi.fn<HistoryMouseEvent["preventDefault"]>(() => {
				onPreventDefault?.();
			}),
		};
	}

	it("suppresses native browser history navigation for back and forward mouse buttons", () => {
		const backEvent = mouseEvent({ button: 3 });
		const forwardEvent = mouseEvent({ button: 4 });
		const middleEvent = mouseEvent({ button: 1 });

		suppressNativeHistoryNavigation(backEvent);
		suppressNativeHistoryNavigation(forwardEvent);
		suppressNativeHistoryNavigation(middleEvent);

		expect(backEvent.preventDefault).toHaveBeenCalledOnce();
		expect(forwardEvent.preventDefault).toHaveBeenCalledOnce();
		expect(middleEvent.preventDefault).not.toHaveBeenCalled();
	});

	it("ignores non-history mouse buttons without preventing default navigation", () => {
		const navigate = vi.fn<Navigate>();
		const event = mouseEvent({ button: 1 });

		navigateFromMouseButton(event, navigate);

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
	});

	it("prevents default before cleanup gating history mouse navigation", () => {
		const order: string[] = [];
		const overlay = document.createElement("div");
		overlay.setAttribute("data-preview-overlay", "");
		document.body.append(overlay);
		onTestFinished(() => overlay.remove());
		const querySelector = document.querySelector.bind(document);
		const overlayCheck = vi.spyOn(document, "querySelector").mockImplementation((selectors: string) => {
			order.push("ignore-check");
			return querySelector(selectors);
		});
		const navigate = vi.fn<Navigate>();

		navigateFromMouseButton(
			mouseEvent({ button: 3, timeStamp: 1_000, onPreventDefault: () => order.push("prevent") }),
			navigate,
		);

		expect(order).toEqual(["prevent", "ignore-check"]);
		expect(navigate).not.toHaveBeenCalled();

		overlayCheck.mockRestore();
		overlay.remove();
		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_005 }), navigate);

		expect(navigate).toHaveBeenCalledExactlyOnceWith("back");
	});

	it("does not record history mouse events ignored behind a dialog", () => {
		const navigate = vi.fn<Navigate>();
		setDialog(downloadDialog());
		const ignored = mouseEvent({ button: 3, timeStamp: 1_000 });

		navigateFromMouseButton(ignored, navigate);

		expect(ignored.preventDefault).toHaveBeenCalledOnce();
		expect(navigate).not.toHaveBeenCalled();

		resetDialog();
		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_005 }), navigate);

		expect(navigate).toHaveBeenCalledExactlyOnceWith("back");
	});

	it("navigates back for the back history mouse button", () => {
		const navigate = vi.fn<Navigate>();
		const event = mouseEvent({ button: 3, timeStamp: 1_000 });

		navigateFromMouseButton(event, navigate);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(navigate).toHaveBeenCalledExactlyOnceWith("back");
	});

	it("navigates forward for the forward history mouse button", () => {
		const navigate = vi.fn<Navigate>();

		navigateFromMouseButton(mouseEvent({ button: 4, timeStamp: 1_000 }), navigate);

		expect(navigate).toHaveBeenCalledExactlyOnceWith("forward");
	});

	it("suppresses duplicate mouseup and auxclick events from the same button", () => {
		const navigate = vi.fn<Navigate>();
		const mouseUp = mouseEvent({ button: 3, timeStamp: 1_000 });
		const duplicateAuxClick = mouseEvent({ button: 3, timeStamp: 1_005 });

		navigateFromMouseButton(mouseUp, navigate);
		navigateFromMouseButton(duplicateAuxClick, navigate);

		expect(mouseUp.preventDefault).toHaveBeenCalledOnce();
		expect(duplicateAuxClick.preventDefault).toHaveBeenCalledOnce();
		expect(navigate).toHaveBeenCalledExactlyOnceWith("back");

		// The dropped duplicate did not restart the window, which is measured from the first event.
		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_250 }), navigate);

		expect(navigate).toHaveBeenCalledTimes(2);
	});

	it("records a later same-button event outside the duplicate window", () => {
		const navigate = vi.fn<Navigate>();

		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_000 }), navigate);
		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_250 }), navigate);

		expect(navigate).toHaveBeenCalledTimes(2);

		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_499 }), navigate);

		expect(navigate).toHaveBeenCalledTimes(2);
	});

	it("navigates for different history buttons inside the duplicate window", () => {
		const navigate = vi.fn<Navigate>();

		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_000 }), navigate);
		navigateFromMouseButton(mouseEvent({ button: 4, timeStamp: 1_005 }), navigate);

		expect(navigate.mock.calls).toEqual([["back"], ["forward"]]);
	});

	it("forgets the last history mouse event when the app session resets", () => {
		const navigate = vi.fn<Navigate>();

		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_000 }), navigate);
		resetAppSession();
		navigateFromMouseButton(mouseEvent({ button: 3, timeStamp: 1_005 }), navigate);

		expect(navigate).toHaveBeenCalledTimes(2);
	});
});
