/* @vitest-environment happy-dom */
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type {
	AppState,
	BrowseLocation,
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	HeadObjectDetails,
	ListPrefixResult,
	ObjectRow,
	PreviewResult,
	TabId,
} from "../../../../../shared/types.js";
import { enqueueTabWrite } from "../../../app/viewState.js";
import { resetAppSession } from "../../../state/appSession.js";
import { bucketListStore } from "../../../state/bucketListStore.js";
import { closeCommandPalette, openCommandPalette } from "../../../state/commandPaletteStore.js";
import {
	closeContextMenus,
	isContextMenuOpen,
	showBucketContextMenu,
	showContextMenu,
} from "../../../state/contextMenuStore.js";
import { bucketMenu, objectMenu } from "../../../state/contextMenuTestFixtures.js";
import { setDialog } from "../../../state/dialogStore.js";
import { getInspectorDetails, setInspector, setPreview } from "../../../state/objectDetailsStore.js";
import { getFocusedRowId, setFocusedRowId } from "../../../state/objectListFocusStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { requestLifecycleStore, setPreviewRequest } from "../../../state/requestLifecycleStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	navigateFromMouseButton,
	navigateHistory,
	navigateUp,
	openFolderInNewTab,
	openRow,
	suppressNativeHistoryNavigation,
} from "./browserNavigation.js";

type ListPrefix = BuckyApi["listPrefix"];
type HistoryMouseEvent = Parameters<typeof navigateFromMouseButton>[0];
const STALE_PREFIX_NAVIGATION_STATUS = "Navigation context changed. Repeat the navigation to continue.";

const preview: PreviewResult = { bytesFetched: 12, kind: "text", text: "ok", title: "logs/app.log" };
type UpdateTab = BuckyApi["updateTab"];

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

function openDownloadDialog(): void {
	setDialog({
		kind: "download",
		keys: ["logs/manifest.json"],
		prefixes: [],
		source: { tabId, connectionId, bucket: "example-backups", prefix: "logs/" },
		destination: "/tmp/downloads",
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "rename",
		rememberDefault: false,
		alwaysAsk: false,
	});
}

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

function listing(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
	return {
		bucket: "example-backups",
		prefix: "configs/",
		rows: [],
		isTruncated: false,
		loadedCount: 0,
		statusMessage: "End of prefix.",
		...overrides,
	};
}

/**
 * Seeds the stores with `activeTab` (or no active tab) plus a selection to be
 * cleared, and installs an api whose `updateTab` activates the written tab.
 */
function setup(options: { activeTab?: BrowseTabState; listPrefix?: ListPrefix; updateTab?: UpdateTab } = {}) {
	const activeTab = "activeTab" in options ? options.activeTab : tab();
	const initialState = activeTab ? stateWithTab(activeTab) : { ...makeState(), tabs: [] };
	setRendererSnapshot(makeSnapshot(initialState));
	setObjectPage(objectPage());
	setInspector(inspector);
	setFocusedRowId("object:configs/manifest.json");
	showContextMenu(objectMenu());
	const api = installMockApi(undefined, {
		listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => []),
		listPrefix: vi.fn<ListPrefix>(options.listPrefix ?? (async () => listing())),
		updateTab: vi.fn<UpdateTab>(options.updateTab ?? (async (written) => stateWithTab(written))),
	});
	return { api, initialState };
}

/** The request that lists a navigation's destination; its id comes from a sequence shared by every request. */
function listRequest(prefix: string, bucket = "example-backups") {
	return { connectionId, bucket, prefix, requestId: expect.any(String) };
}

/** The tabs navigation persisted. Listing the destination writes the tab once more, as loaded. */
function navigationWrites(api: BuckyApi): BrowseTabState[] {
	return vi
		.mocked(api.updateTab)
		.mock.calls.map(([written]) => written)
		.filter((written) => !written.loaded);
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
		const { api } = setup({ activeTab: undefined });

		await navigateHistory("back");
		await navigateUp();
		await openRow(objectRow());

		expect(api.updateTab).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(api.headObject).not.toHaveBeenCalled();
	});

	it("does not navigate when no history target or parent prefix is available", async () => {
		const { api } = setup({ activeTab: tab({ prefix: "" }) });

		await navigateHistory("back");
		await navigateHistory("forward");
		await navigateUp();

		expect(api.updateTab).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(api.headObject).not.toHaveBeenCalled();
	});

	it("does not navigate when a bucket source cannot be built", async () => {
		const { api } = setup({
			activeTab: tab({
				bucket: undefined,
				historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
			}),
		});

		await navigateHistory("back");
		await navigateUp();
		await openRow(objectRow());

		expect(api.updateTab).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.listPrefix).not.toHaveBeenCalled();
		// The object row went to the preview, which has nothing to load without a bucket.
		expect(api.headObject).not.toHaveBeenCalled();
		expect(api.preview).not.toHaveBeenCalled();
	});

	it("does not navigate when navigation persistence is not current", async () => {
		const { api, initialState } = setup({
			activeTab: tab({ prefix: "configs/database/" }),
			updateTab: async () => stateWithTab(tab({ prefix: "archive/" })),
		});

		await navigateUp();

		expect(getRendererSnapshot()?.state).toBe(initialState);
		expectSelectionKept();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(api.headObject).not.toHaveBeenCalled();
		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_PREFIX_NAVIGATION_STATUS,
		});
	});
});

describe("browser history navigation", () => {
	it("navigates same-bucket history without visible-bucket loading", async () => {
		const { api } = setup({
			activeTab: tab({
				prefix: "",
				historyBack: [],
				historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
			}),
		});

		await navigateHistory("forward");

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				prefix: "configs/",
				historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
				historyForward: [],
			}),
		);
		expectSelectionCleared();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(listRequest("configs/"));
	});

	it("navigates history across buckets and loads the visible target bucket", async () => {
		let bucketsWhileListing: BucketSummary[] | undefined;
		const { api } = setup({
			activeTab: tab({
				bucket: "example-backups",
				prefix: "configs/",
				historyBack: [{ connectionId, bucket: "reports", prefix: "archive/" }],
				historyForward: [],
			}),
			listPrefix: async () => {
				bucketsWhileListing = bucketListStore.state.buckets;
				return listing({ bucket: "reports", prefix: "archive/" });
			},
		});

		await navigateHistory("back");

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				bucket: "reports",
				prefix: "archive/",
				historyBack: [],
				historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
			}),
		);
		expectSelectionCleared();
		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(connectionId);
		expect(bucketsWhileListing).toMatchObject([{ name: "reports", status: "unverified" }]);
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(listRequest("archive/", "reports"));
	});
});

describe("browser parent navigation", () => {
	it("navigates to the parent prefix after persisting tab state", async () => {
		const { api } = setup({
			activeTab: tab({
				prefix: "configs/database/",
				selectedKeys: ["configs/database/manifest.json"],
				selectedRowIds: ["object:configs/database/manifest.json"],
			}),
		});

		await navigateUp();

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
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(listRequest("configs/"));
	});
});

describe("browser row opening", () => {
	it("opens prefix rows through navigation and object rows through preview loading", async () => {
		const { api } = setup({ activeTab: tab({ prefix: "" }) });

		await openRow(prefixRow("configs/"));
		expectSelectionCleared();
		await openRow(objectRow("configs/manifest.json"));

		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/", loaded: false }));
		expect(navigationWrites(api)).toHaveLength(1);
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(listRequest("configs/"));
		expect(api.headObject).toHaveBeenCalledExactlyOnceWith(
			connectionId,
			"example-backups",
			"configs/manifest.json",
			false,
		);
		expect(api.preview).toHaveBeenCalledOnce();
	});

	it("opens prefix rows in fresh tabs without carrying the source view state", async () => {
		const currentTab = tab({
			prefix: "",
			filterText: "config",
			selectedKeys: ["manifest.json"],
			selectedRowIds: ["object:manifest.json"],
			historyBack: [{ connectionId, bucket: "archive", prefix: "old/" }],
		});
		const { api } = setup({ activeTab: currentTab });

		await openFolderInNewTab(prefixRow("configs/"));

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
		expect(api.listPrefix).toHaveBeenCalledExactlyOnceWith(listRequest("configs/"));
		// Listing the destination persists the new tab, not the one it was opened from, as loaded.
		expect(api.updateTab).toHaveBeenLastCalledWith({ ...target, loaded: true });
		expectSelectionCleared();
	});

	it("ignores new-tab requests for object rows", async () => {
		const { api } = setup();

		await openFolderInNewTab(objectRow());

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(api.listPrefix).not.toHaveBeenCalled();
		expectSelectionKept();
	});
});

describe("browser navigation persistence", () => {
	it("waits for earlier tab writes before persisting the navigation", async () => {
		let whenListingStarted: { page: ObjectPageState; state: AppState | undefined } | undefined;
		const { api } = setup({
			activeTab: tab({ prefix: "" }),
			listPrefix: async () => {
				whenListingStarted = { page: getObjectPage(), state: getRendererSnapshot()?.state };
				return listing();
			},
		});
		const selection = Promise.withResolvers<void>();
		void enqueueTabWrite(() => selection.promise);

		const navigated = openRow(prefixRow("configs/"));
		await Promise.resolve();
		expect(api.updateTab).not.toHaveBeenCalled();

		selection.resolve();
		await navigated;

		const target = vi.mocked(api.updateTab).mock.calls[0]?.[0];
		expect(target).toMatchObject({ id: tabId, prefix: "configs/", loaded: false });
		expect(whenListingStarted?.state).toEqual(stateWithTab(target!));
		expect(whenListingStarted?.page).toEqual({
			rows: [],
			isTruncated: false,
			loading: true,
			status: "Loading prefix.",
			transition: "navigation",
			fullyLoaded: false,
		});
	});

	it("reports a stale navigation when the active tab changed while it waited", async () => {
		const { api } = setup({ activeTab: tab({ prefix: "" }) });
		const earlier = Promise.withResolvers<void>();
		void enqueueTabWrite(() => earlier.promise);

		const navigated = openRow(prefixRow("configs/"));
		const movedState = stateWithTab(tab({ prefix: "archive/" }));
		setRendererSnapshot(makeSnapshot(movedState));
		earlier.resolve();
		await navigated;

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getRendererSnapshot()?.state).toBe(movedState);
		expect(api.listPrefix).not.toHaveBeenCalled();
		expectSelectionKept();
		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_PREFIX_NAVIGATION_STATUS,
		});
	});

	it("reports a stale navigation when the active tab changes while the destination is listed", async () => {
		const { api } = setup({
			activeTab: tab({ prefix: "" }),
			listPrefix: async () => {
				setRendererSnapshot(makeSnapshot(stateWithTab(tab({ prefix: "archive/" }))));
				return listing();
			},
		});

		await openRow(prefixRow("configs/"));

		// Only the navigation wrote the tab: the listing it no longer belongs to does not mark it loaded.
		expect(api.updateTab).toHaveBeenCalledOnce();
		expect(getObjectPage()).toMatchObject({ loading: false, status: STALE_PREFIX_NAVIGATION_STATUS });
	});

	it("labels still-active navigation failures", async () => {
		const { api, initialState } = setup({
			activeTab: tab({ prefix: "" }),
			updateTab: async () => {
				throw new Error("State store unavailable.");
			},
		});

		await openRow(prefixRow("configs/"));
		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Navigation update failed: State store unavailable.",
		});

		await openFolderInNewTab(prefixRow("configs/"));
		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Open folder in new tab failed: State store unavailable.",
		});

		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(api.listPrefix).not.toHaveBeenCalled();
		expectSelectionKept();
	});

	it("reports a failed navigation as stale when the active tab changed meanwhile", async () => {
		const { api } = setup({
			activeTab: tab({ prefix: "" }),
			updateTab: async () => {
				setRendererSnapshot(makeSnapshot(stateWithTab(tab({ prefix: "archive/" }))));
				throw new Error("State store unavailable.");
			},
		});

		await openRow(prefixRow("configs/"));

		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_PREFIX_NAVIGATION_STATUS,
		});
		expect(api.listPrefix).not.toHaveBeenCalled();
	});
});

describe("browser history mouse navigation", () => {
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

	function location(prefix: string): BrowseLocation {
		return { connectionId, bucket: "example-backups", prefix };
	}

	/** Seeds a tab with history in both directions and nothing open that would gate the mouse buttons. */
	function setupHistory(): BuckyApi {
		const { api } = setup({
			activeTab: tab({
				prefix: "current/",
				historyBack: [location("back-3/"), location("back-2/"), location("back-1/")],
				historyForward: [location("forward-1/")],
			}),
		});
		closeContextMenus();
		return api;
	}

	/**
	 * Presses a history mouse button and lets the navigation it may have started finish: the button
	 * handler does not wait for it, and the next press navigates from the tab the previous one left.
	 */
	async function press(event: HistoryMouseEvent): Promise<void> {
		navigateFromMouseButton(event);
		await enqueueTabWrite(async () => undefined);
		await vi.waitFor(() => expect(requestLifecycleStore.state.pageListRequest).toBeUndefined(), { interval: 1 });
	}

	/** Where the mouse buttons navigated to, in order. */
	function navigatedPrefixes(api: BuckyApi): string[] {
		return navigationWrites(api).map((written) => written.prefix);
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

	it("ignores non-history mouse buttons without preventing default navigation", async () => {
		const api = setupHistory();
		const event = mouseEvent({ button: 1 });

		await press(event);

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(navigatedPrefixes(api)).toEqual([]);
	});

	it("prevents default before cleanup gating history mouse navigation", async () => {
		const api = setupHistory();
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

		await press(mouseEvent({ button: 3, timeStamp: 1_000, onPreventDefault: () => order.push("prevent") }));

		expect(order).toEqual(["prevent", "ignore-check"]);
		expect(navigatedPrefixes(api)).toEqual([]);

		overlayCheck.mockRestore();
		overlay.remove();
		await press(mouseEvent({ button: 3, timeStamp: 1_005 }));

		expect(navigatedPrefixes(api)).toEqual(["back-1/"]);
	});

	it("ignores history mouse navigation while modal or overlay surfaces are active", async () => {
		const api = setupHistory();
		const overlay = document.createElement("div");
		overlay.setAttribute("data-preview-overlay", "");
		const surfaces: [open: () => void, close: () => void][] = [
			[openDownloadDialog, () => setDialog({ kind: "none" })],
			[openCommandPalette, closeCommandPalette],
			[() => setPreview(preview), () => setPreview(undefined)],
			[() => showContextMenu(objectMenu()), closeContextMenus],
			[() => showBucketContextMenu(bucketMenu()), closeContextMenus],
			[
				() => setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" }),
				() => setPreviewRequest(undefined),
			],
			[() => document.body.append(overlay), () => overlay.remove()],
		];
		onTestFinished(() => overlay.remove());

		for (const [index, [open, close]] of surfaces.entries()) {
			open();
			await press(mouseEvent({ button: 3, timeStamp: 1_000 * (index + 1) }));
			close();
		}

		expect(navigatedPrefixes(api)).toEqual([]);
		await press(mouseEvent({ button: 3, timeStamp: 10_000 }));
		expect(navigatedPrefixes(api)).toEqual(["back-1/"]);
	});

	it("does not record history mouse events ignored behind a dialog", async () => {
		const api = setupHistory();
		openDownloadDialog();
		const ignored = mouseEvent({ button: 3, timeStamp: 1_000 });

		await press(ignored);

		expect(ignored.preventDefault).toHaveBeenCalledOnce();
		expect(navigatedPrefixes(api)).toEqual([]);

		setDialog({ kind: "none" });
		await press(mouseEvent({ button: 3, timeStamp: 1_005 }));

		expect(navigatedPrefixes(api)).toEqual(["back-1/"]);
	});

	it("navigates back for the back history mouse button", async () => {
		const api = setupHistory();
		const event = mouseEvent({ button: 3, timeStamp: 1_000 });

		await press(event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(navigatedPrefixes(api)).toEqual(["back-1/"]);
	});

	it("navigates forward for the forward history mouse button", async () => {
		const api = setupHistory();

		await press(mouseEvent({ button: 4, timeStamp: 1_000 }));

		expect(navigatedPrefixes(api)).toEqual(["forward-1/"]);
	});

	it("suppresses duplicate mouseup and auxclick events from the same button", async () => {
		const api = setupHistory();
		const mouseUp = mouseEvent({ button: 3, timeStamp: 1_000 });
		const duplicateAuxClick = mouseEvent({ button: 3, timeStamp: 1_005 });

		await press(mouseUp);
		await press(duplicateAuxClick);

		expect(mouseUp.preventDefault).toHaveBeenCalledOnce();
		expect(duplicateAuxClick.preventDefault).toHaveBeenCalledOnce();
		expect(navigatedPrefixes(api)).toEqual(["back-1/"]);

		// The dropped duplicate did not restart the window, which is measured from the first event.
		await press(mouseEvent({ button: 3, timeStamp: 1_250 }));

		expect(navigatedPrefixes(api)).toEqual(["back-1/", "back-2/"]);
	});

	it("records a later same-button event outside the duplicate window", async () => {
		const api = setupHistory();

		await press(mouseEvent({ button: 3, timeStamp: 1_000 }));
		await press(mouseEvent({ button: 3, timeStamp: 1_250 }));

		expect(navigatedPrefixes(api)).toEqual(["back-1/", "back-2/"]);

		await press(mouseEvent({ button: 3, timeStamp: 1_499 }));

		expect(navigatedPrefixes(api)).toEqual(["back-1/", "back-2/"]);
	});

	it("navigates for different history buttons inside the duplicate window", async () => {
		const api = setupHistory();

		await press(mouseEvent({ button: 3, timeStamp: 1_000 }));
		await press(mouseEvent({ button: 4, timeStamp: 1_005 }));

		// Forward from the back destination returns to where the first press left.
		expect(navigatedPrefixes(api)).toEqual(["back-1/", "current/"]);
	});

	it("forgets the last history mouse event when the app session resets", async () => {
		const before = setupHistory();
		await press(mouseEvent({ button: 3, timeStamp: 1_000 }));
		expect(navigatedPrefixes(before)).toEqual(["back-1/"]);

		resetAppSession();
		const after = setupHistory();
		await press(mouseEvent({ button: 3, timeStamp: 1_005 }));

		expect(navigatedPrefixes(after)).toEqual(["back-1/"]);
	});
});
