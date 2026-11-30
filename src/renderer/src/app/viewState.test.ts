/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import type { AppState, BrowseTabState, ConnectionId, TabId } from "../../../shared/types.js";
import { resetAppSession } from "../state/appSession.js";
import type { ConnectionSelectionSource } from "../state/dialogSources.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../state/rendererSnapshotStore.js";
import { makeSnapshot } from "../test/appTestFixtures.js";
import { installMockApi } from "../test/appTestRender.js";
import { enqueueTabWrite, updateActiveTab, updateViewState } from "./viewState.js";

type UpdateTab = BuckyApi["updateTab"];

const STALE_VIEW_STATE_STATUS = "View state changed. Repeat the action to continue.";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;

const source: ConnectionSelectionSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "reports/",
};

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "reports/",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

function appState(tab: BrowseTabState): AppState {
	return {
		schemaVersion: 1,
		activeTabId: tab.id,
		tabs: [tab],
		layout: {
			diagnosticsOpen: false,
			inspectorOpen: true,
			transferDrawerOpen: true,
		},
		recentReports: [],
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

function showTab(tab: BrowseTabState): AppState {
	const state = appState(tab);
	setRendererSnapshot(makeSnapshot(state));
	return state;
}

/** Seeds the stores with the active tab and installs an api whose `updateTab` echoes the written tab back. */
function setup(updateTab: UpdateTab = async (tab) => appState(tab)) {
	const initialState = showTab(activeTab());
	setObjectPage(objectPage());
	const api = installMockApi(undefined, { updateTab: vi.fn<UpdateTab>(updateTab) });
	return { api, initialState };
}

describe("updateActiveTab", () => {
	it("merges patches into active tabs and applies returned app state", async () => {
		const nextState = appState(activeTab({ filterText: "errors" }));
		const { api } = setup(async () => nextState);

		const updated = await updateActiveTab({ filterText: "errors" });

		expect(updated).toBe(true);
		expect(api.updateTab).toHaveBeenCalledWith({
			...activeTab(),
			filterText: "errors",
		});
		expect(getRendererSnapshot()?.state).toBe(nextState);
		expect(getObjectPage()).toEqual(objectPage());
	});

	it("falls back to a default tab when no active tab is available", async () => {
		const { api } = setup();
		setRendererSnapshot(makeSnapshot({ ...appState(activeTab()), tabs: [] }));

		const updated = await updateActiveTab({ prefix: "logs/" });

		expect(updated).toBe(true);
		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				prefix: "logs/",
				filterText: "",
				selectedKeys: [],
				selectedRowIds: [],
				loaded: false,
				historyBack: [],
				historyForward: [],
			}),
		);
		expect(getRendererSnapshot()?.state.tabs).toEqual([
			expect.objectContaining({
				prefix: "logs/",
				loaded: false,
			}),
		]);
	});

	it("suppresses stale successful updates and writes stale status", async () => {
		let movedState: AppState | undefined;
		const { api } = setup(async (tab) => {
			movedState = showTab(activeTab({ prefix: "archive/" }));
			return appState(tab);
		});

		const updated = await updateActiveTab({ filterText: "errors" }, { source, staleStatus: "Selection changed." });

		expect(updated).toBe(false);
		expect(api.updateTab).toHaveBeenCalledOnce();
		expect(getRendererSnapshot()?.state).toBe(movedState);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: "Selection changed.",
		});
	});

	it("treats returned app states without the target active tab as stale", async () => {
		const { initialState } = setup(async () => appState(activeTab({ prefix: "archive/" })));

		const updated = await updateActiveTab({ filterText: "errors" }, { source });

		expect(updated).toBe(false);
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_VIEW_STATE_STATUS,
		});
	});

	it("drops a queued update whose tab context was replaced before it started", async () => {
		const navigation = Promise.withResolvers<AppState>();
		const { api } = setup(async (tab) => (tab.prefix === "archive/" ? navigation.promise : appState(tab)));

		const navigated = updateActiveTab({ prefix: "archive/" });
		const selected = updateActiveTab({ selectedKeys: ["reports/a.txt"] }, { source });
		await Promise.resolve();
		expect(api.updateTab).toHaveBeenCalledOnce();

		const archiveState = appState(activeTab({ prefix: "archive/" }));
		navigation.resolve(archiveState);

		await expect(navigated).resolves.toBe(true);
		await expect(selected).resolves.toBe(false);
		expect(api.updateTab).toHaveBeenCalledOnce();
		expect(getRendererSnapshot()?.state).toBe(archiveState);
		expect(getObjectPage()).toEqual(objectPage());
	});
});

describe("updateViewState", () => {
	it("writes labeled failures for still-active updateViewState errors", async () => {
		const { initialState } = setup(async () => {
			throw new Error("State store unavailable.");
		});

		const updated = await updateViewState({ filterText: "errors" }, "Filter update failed");

		expect(updated).toBe(false);
		expect(getRendererSnapshot()?.state).toBe(initialState);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Filter update failed: State store unavailable.",
		});
	});

	it("suppresses raw failures after the source goes stale", async () => {
		// The active tab is read when the action runs, so it has to move while
		// `updateTab` is in flight for the update to land stale.
		let movedState: AppState | undefined;
		setup(async () => {
			movedState = showTab(activeTab({ prefix: "archive/" }));
			throw new Error("State store unavailable.");
		});

		const updated = await updateViewState({ filterText: "errors" }, "Filter update failed");

		expect(updated).toBe(false);
		expect(getRendererSnapshot()?.state).toBe(movedState);
		expect(getObjectPage()).toEqual({
			...objectPage(),
			loading: false,
			status: STALE_VIEW_STATE_STATUS,
		});
	});

	it("persists the patch for the tab it started from", async () => {
		const { api } = setup();

		const updated = await updateViewState({ filterText: "errors" }, "Filter update failed");

		expect(updated).toBe(true);
		expect(api.updateTab).toHaveBeenCalledWith({ ...activeTab(), filterText: "errors" });
		expect(getRendererSnapshot()?.state).toEqual(appState(activeTab({ filterText: "errors" })));
	});
});

describe("tab write queue", () => {
	it("starts each write only after the previous one settled", async () => {
		const first = Promise.withResolvers<string>();
		const order: string[] = [];

		const firstResult = enqueueTabWrite(async () => {
			order.push("first:start");
			const value = await first.promise;
			order.push("first:end");
			return value;
		});
		const secondResult = enqueueTabWrite(async () => {
			order.push("second:start");
			return "second";
		});
		await Promise.resolve();

		expect(order).toEqual(["first:start"]);
		first.resolve("first");
		await expect(firstResult).resolves.toBe("first");
		await expect(secondResult).resolves.toBe("second");
		expect(order).toEqual(["first:start", "first:end", "second:start"]);
	});

	it("keeps draining after a write rejects", async () => {
		const failed = enqueueTabWrite(async () => {
			throw new Error("write failed");
		});
		const next = enqueueTabWrite(async () => "next");

		await expect(failed).rejects.toThrow("write failed");
		await expect(next).resolves.toBe("next");
	});

	it("does not hold a new app session behind the previous session's writes", async () => {
		void enqueueTabWrite(() => new Promise<void>(() => undefined));

		resetAppSession();

		await expect(enqueueTabWrite(async () => "next")).resolves.toBe("next");
	});
});
