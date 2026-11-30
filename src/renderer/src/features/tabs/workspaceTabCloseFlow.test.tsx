/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, BrowseTabState, RendererSnapshot, TabId } from "../../../../shared/types.js";
import {
	connectionId,
	emitNativeMenuCommand,
	installAppTestHooks,
	makeSnapshot,
	makeState,
	nextTick,
	renderWithMockApi,
	tabId,
} from "../../test/appTestHarness.js";

type ListPrefix = BuckyApi["listPrefix"];

function stateWithSecondTab(second: BrowseTabState) {
	const state = makeState();
	const active = state.tabs[0]!;
	state.tabs = [active, second];
	return state;
}

function stateWithDbSnapshotsTab(patch: Partial<BrowseTabState> = {}) {
	return stateWithSecondTab(dbSnapshotsTab(patch));
}

function bucketObjectListPrefix() {
	return vi.fn<ListPrefix>(async (request) => ({
		bucket: request.bucket,
		prefix: request.prefix,
		rows: [
			{
				id: `object:${request.bucket}.txt`,
				type: "object" as const,
				key: `${request.bucket}.txt`,
				displayName: `${request.bucket}.txt`,
				size: 10,
			},
		],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	}));
}

function connectionShellTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: "tab_second" as TabId,
		connectionId,
		prefix: "",
		filterText: "",
		selectedKeys: [],
		loaded: false,
		...patch,
	};
}

function dbSnapshotsTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: "tab_second" as TabId,
		connectionId,
		bucket: "db-snapshots",
		prefix: "",
		filterText: "",
		selectedKeys: [],
		loaded: false,
		...patch,
	};
}

function logsArchiveTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: "tab_third" as TabId,
		connectionId,
		bucket: "logs",
		prefix: "archive/",
		filterText: "",
		selectedKeys: [],
		loaded: false,
		...patch,
	};
}

type CloseTab = BuckyApi["closeTab"];
type ListBuckets = BuckyApi["listBuckets"];
type OnSnapshotChanged = BuckyApi["onSnapshotChanged"];
type BucketListResult = Awaited<ReturnType<ListBuckets>>;

interface CloseTrigger {
	(context: { api: BuckyApi; user: UserEvent }): Promise<void>;
}

const activeCloseTriggers: [string, CloseTrigger][] = [
	[
		"the close button",
		async ({ user }) => {
			await user.click(await screen.findByRole("button", { name: "Close tab s3://example-backups/" }));
		},
	],
	[
		"the keyboard",
		async ({ user }) => {
			await user.keyboard("{Control>}w{/Control}");
		},
	],
	[
		"middle click",
		async ({ api }) => {
			const activeTabButton = await screen.findByRole("tab", {
				name: "Activate tab s3://example-backups/",
			});
			fireEvent(activeTabButton, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
			await nextTick();
			expect(api.closeTab).not.toHaveBeenCalled();
			fireEvent(activeTabButton, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
		},
	],
];

describe("workspace tab close flow", () => {
	installAppTestHooks();

	it.each(activeCloseTriggers)(
		"closes the active tab from %s and loads the next tab",
		async (_trigger, closeActiveTab) => {
			const listPrefix = bucketObjectListPrefix();
			const { api } = await renderWithMockApi({
				appState: stateWithDbSnapshotsTab(),
				api: { listPrefix },
			});
			const user = userEvent.setup();

			expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
			await closeActiveTab({ api, user });

			await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
			await waitFor(() =>
				expect(api.listPrefix).toHaveBeenLastCalledWith(
					expect.objectContaining({
						connectionId,
						bucket: "db-snapshots",
						prefix: "",
					}),
				),
			);
			expect(await screen.findByText("db-snapshots.txt")).toBeInTheDocument();
		},
	);

	it("shows close controls on tabs and closes inactive tabs directly", async () => {
		const state = stateWithDbSnapshotsTab({ prefix: "daily/" });
		const inactiveTab = state.tabs[1]!;
		const { api } = await renderWithMockApi({ appState: state });
		const user = userEvent.setup();

		expect(await screen.findByRole("button", { name: "Close tab s3://example-backups/" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Close tab s3://db-snapshots/daily/" })).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Close tab s3://db-snapshots/daily/" }));

		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(inactiveTab.id));
		expect(screen.queryByRole("button", { name: "Close tab s3://db-snapshots/daily/" })).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
	});

	it("moves focus to the successor after closing the focused active tab", async () => {
		const state = stateWithDbSnapshotsTab();
		const activeTab = state.tabs[0]!;
		const { api } = await renderWithMockApi({ appState: state });
		const user = userEvent.setup();
		const activeClose = await screen.findByRole("button", {
			name: "Close tab s3://example-backups/",
		});

		activeClose.focus();
		expect(activeClose).toHaveFocus();
		await user.keyboard("{Enter}");

		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
		const successor = await screen.findByRole("tab", {
			name: "Activate tab s3://db-snapshots/",
		});
		await waitFor(() => expect(successor).toHaveFocus());
		expect(successor).toHaveAttribute("aria-selected", "true");
		expect(screen.getByRole("button", { name: "Close tab s3://db-snapshots/" })).toHaveAttribute("tabindex", "0");
	});

	it("does not steal focus moved elsewhere while an active close is pending", async () => {
		const closeTab = Promise.withResolvers<AppState>();
		const state = stateWithDbSnapshotsTab();
		const activeTab = state.tabs[0]!;
		const successor = state.tabs[1]!;
		const { api } = await renderWithMockApi({
			appState: state,
			api: { closeTab: vi.fn<CloseTab>(() => closeTab.promise) },
		});
		const user = userEvent.setup();
		const activeClose = await screen.findByRole("button", {
			name: "Close tab s3://example-backups/",
		});

		activeClose.focus();
		await user.keyboard("{Enter}");
		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
		const newTab = screen.getByRole("button", { name: "New tab" });
		newTab.focus();

		await act(async () => {
			closeTab.resolve({
				...state,
				activeTabId: successor.id,
				tabs: [successor],
			});
			await closeTab.promise;
		});

		expect(await screen.findByRole("tab", { name: "Activate tab s3://db-snapshots/" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(newTab).toHaveFocus();
	});

	it("does not steal focus moved elsewhere while an active close fails", async () => {
		const closeTab = Promise.withResolvers<AppState>();
		const state = stateWithDbSnapshotsTab();
		const activeTab = state.tabs[0]!;
		const { api } = await renderWithMockApi({
			appState: state,
			api: { closeTab: vi.fn<CloseTab>(() => closeTab.promise) },
		});
		const user = userEvent.setup();
		const activeClose = await screen.findByRole("button", {
			name: "Close tab s3://example-backups/",
		});

		activeClose.focus();
		await user.keyboard("{Enter}");
		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
		const newTab = screen.getByRole("button", { name: "New tab" });
		newTab.focus();

		await act(async () => {
			closeTab.reject(new Error("State store unavailable."));
			await closeTab.promise.catch(() => undefined);
		});

		await waitFor(() =>
			expect(screen.getAllByText("Close tab failed: State store unavailable.").length).toBeGreaterThan(0),
		);
		expect(activeClose).toBeInTheDocument();
		expect(newTab).toHaveFocus();
	});

	it("surfaces a failed close without an unhandled rejection", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();

		expect(await screen.findByText("manifest.json")).toBeInTheDocument();
		vi.mocked(api.closeTab).mockRejectedValueOnce(new Error("State store unavailable."));
		process.on("unhandledRejection", onUnhandled);
		try {
			await user.keyboard("{Control>}w{/Control}");

			await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
			await waitFor(() =>
				expect(screen.getAllByText("Close tab failed: State store unavailable.").length).toBeGreaterThan(0),
			);
			expect(screen.getByText("manifest.json")).toBeInTheDocument();
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});

	it("announces a pending close and prevents repeated close-button requests", async () => {
		const closeRequest = Promise.withResolvers<AppState>();
		const state = stateWithDbSnapshotsTab();
		const activeTab = state.tabs[0]!;
		const { api } = await renderWithMockApi({
			appState: state,
			api: { closeTab: vi.fn<CloseTab>(() => closeRequest.promise) },
		});
		const user = userEvent.setup();

		await user.click(await screen.findByRole("button", { name: "Close tab s3://example-backups/" }));
		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));

		const pendingClose = screen.getByRole("button", {
			name: "Closing tab s3://example-backups/",
		});
		expect(pendingClose).toBeDisabled();
		expect(pendingClose).toHaveAttribute("aria-busy", "true");
		await user.click(pendingClose);
		expect(api.closeTab).toHaveBeenCalledOnce();

		await act(async () => {
			closeRequest.reject(new Error("State store unavailable."));
			await closeRequest.promise.catch(() => undefined);
		});

		expect(await screen.findByRole("button", { name: "Close tab s3://example-backups/" })).toBeEnabled();
	});

	it("coalesces repeated keyboard close commands while persistence is pending", async () => {
		const closeRequest = Promise.withResolvers<AppState>();
		const state = stateWithDbSnapshotsTab();
		const activeTab = state.tabs[0]!;
		const successor = state.tabs[1]!;
		const { api } = await renderWithMockApi({
			appState: state,
			api: { closeTab: vi.fn<CloseTab>(() => closeRequest.promise) },
		});
		const user = userEvent.setup();

		await user.keyboard("{Control>}w{/Control}");
		await user.keyboard("{Control>}w{/Control}");
		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
		expect(api.closeTab).toHaveBeenCalledOnce();

		await act(async () => {
			closeRequest.resolve({
				...state,
				activeTabId: successor.id,
				tabs: [successor],
			});
			await closeRequest.promise;
		});

		expect(await screen.findByRole("tab", { name: "Activate tab s3://db-snapshots/" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});

	it("closes the active no-connection shell tab without loading buckets or prefixes", async () => {
		const shellTab: BrowseTabState = {
			id: "tab_shell" as TabId,
			prefix: "",
			filterText: "",
			selectedKeys: [],
			selectedRowIds: [],
			loaded: false,
			historyBack: [],
			historyForward: [],
		};
		const state = makeState();
		state.activeTabId = shellTab.id;
		state.tabs = [shellTab];
		const { api } = await renderWithMockApi({ appState: state });

		await screen.findByLabelText("Close tab New tab");
		vi.mocked(api.closeTab).mockClear();
		vi.mocked(api.listBuckets).mockClear();
		vi.mocked(api.listPrefix).mockClear();

		await emitNativeMenuCommand(api, "close-tab");

		expect(api.closeTab).toHaveBeenCalledWith(shellTab.id);
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(screen.getByLabelText("Close tab New tab")).toBeInTheDocument();
		expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
	});

	it("accepts the successful close snapshot broadcast as its own successor", async () => {
		const broadcast = snapshotBroadcast();
		const secondTab = dbSnapshotsTab();
		const initialState = stateWithSecondTab(secondTab);
		const closeState: AppState = {
			...initialState,
			activeTabId: secondTab.id,
			tabs: [secondTab],
		};
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
			bucket: request.bucket,
			prefix: request.prefix,
			rows: [],
			isTruncated: false,
			loadedCount: 0,
			statusMessage: "End of prefix.",
		}));
		const closeTab = vi.fn<CloseTab>(async () => {
			broadcast.push(makeSnapshot(closeState));
			return closeState;
		});
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: { closeTab, listPrefix, onSnapshotChanged: broadcast.onSnapshotChanged },
		});
		const user = userEvent.setup();

		await broadcast.whenReady();
		await user.keyboard("{Control>}w{/Control}");

		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
		await waitFor(() => expect(listPrefix).toHaveBeenCalled());
		expect(screen.queryByText("Tab context changed. Repeat the tab action to continue.")).not.toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "Activate tab s3://db-snapshots/" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});

	it("does not restore stale active tabs after delayed tab close responses", async () => {
		const broadcast = snapshotBroadcast();
		const closeTab = Promise.withResolvers<AppState>();
		const secondTab = dbSnapshotsTab();
		const thirdTab = logsArchiveTab();
		const initialState = stateWithSecondTab(secondTab);
		const active = initialState.tabs[0]!;
		const staleCloseState: AppState = {
			...initialState,
			activeTabId: secondTab.id,
			tabs: [secondTab],
		};
		const switchedSnapshot = makeSnapshot({
			...initialState,
			activeTabId: thirdTab.id,
			tabs: [active, secondTab, thirdTab],
		});
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: {
				closeTab: vi.fn<CloseTab>(() => closeTab.promise),
				onSnapshotChanged: broadcast.onSnapshotChanged,
			},
		});
		const user = userEvent.setup();

		expect(await screen.findByText("manifest.json")).toBeInTheDocument();
		vi.mocked(api.listPrefix).mockClear();

		await user.keyboard("{Control>}w{/Control}");

		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
		await broadcast.whenReady();
		act(() => {
			broadcast.push(switchedSnapshot);
		});
		await act(async () => {
			closeTab.resolve(staleCloseState);
			await closeTab.promise;
		});

		expect(await screen.findByText("Tab context changed. Repeat the tab action to continue.")).toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
		expect(api.listPrefix).not.toHaveBeenCalled();
	});

	it("ignores post-close bucket discovery after active tab snapshot changes", async () => {
		const broadcast = snapshotBroadcast();
		const postCloseBuckets = Promise.withResolvers<BucketListResult>();
		const secondTab = connectionShellTab();
		const thirdTab = logsArchiveTab();
		const initialState = stateWithSecondTab(secondTab);
		const switchedSnapshot = makeSnapshot({
			...initialState,
			activeTabId: thirdTab.id,
			tabs: [secondTab, thirdTab],
		});
		const listBuckets = vi
			.fn<ListBuckets>()
			.mockResolvedValueOnce([{ name: "example-backups", status: "verified" as const, manuallyPinned: false }])
			.mockImplementationOnce(() => postCloseBuckets.promise);
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: { listBuckets, onSnapshotChanged: broadcast.onSnapshotChanged },
		});
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		await screen.findByLabelText("Open bucket example-backups");
		await user.keyboard("{Control>}w{/Control}");

		await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
		await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
		expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
		await broadcast.whenReady();
		act(() => {
			broadcast.push(switchedSnapshot);
		});
		await act(async () => {
			postCloseBuckets.resolve([{ name: "stale-after-close", status: "verified" as const, manuallyPinned: false }]);
			await postCloseBuckets.promise;
		});

		await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
		expect(screen.queryByLabelText("Open bucket stale-after-close")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
	});
});

function snapshotBroadcast() {
	let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
	return {
		onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
			pushSnapshot = callback;
			return () => undefined;
		}),
		push(snapshot: RendererSnapshot) {
			pushSnapshot?.(snapshot);
		},
		async whenReady() {
			await waitFor(() => expect(pushSnapshot).toBeDefined());
		},
	};
}
