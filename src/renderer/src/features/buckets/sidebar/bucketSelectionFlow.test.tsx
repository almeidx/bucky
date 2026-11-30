/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	makeSnapshot,
	makeState,
	nextTick,
	renderWithMockApi,
} from "../../../test/appTestHarness.js";
import { APP_SIDEBAR_OVERLAY_QUERY } from "../../workspace/AppShell.js";

function selectableBuckets(...names: string[]): Awaited<ReturnType<BuckyApi["listBuckets"]>> {
	return names.map((name) => ({
		name,
		status: "verified",
		manuallyPinned: false,
	}));
}

function bucketWelcomeListPrefix(): ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>> {
	return vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
		bucket: request.bucket,
		prefix: request.prefix,
		rows: [
			{
				id: `object:${request.bucket}/welcome.txt`,
				type: "object",
				key: "welcome.txt",
				displayName: `${request.bucket}-welcome.txt`,
				size: 18,
			},
		],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	}));
}

function bucketJsonListPrefix(): ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>> {
	return vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
		bucket: request.bucket,
		prefix: request.prefix,
		rows: [
			{
				id: `object:${request.bucket}.json`,
				type: "object",
				key: `${request.bucket}.json`,
				displayName: `${request.bucket}.json`,
				size: 10,
			},
		],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	}));
}

async function renderBucketSelectionReady(options: Parameters<typeof renderWithMockApi>[0] = {}) {
	const result = await renderWithMockApi(options);
	const user = userEvent.setup();

	return { ...result, user };
}

function twoBucketList(): ReturnType<typeof vi.fn<BuckyApi["listBuckets"]>> {
	return vi.fn<BuckyApi["listBuckets"]>(async () => selectableBuckets("example-backups", "logs"));
}

function captureSnapshotPush(): {
	onSnapshotChanged: BuckyApi["onSnapshotChanged"];
	push: (snapshot: RendererSnapshot) => Promise<void>;
} {
	let captured: ((snapshot: RendererSnapshot) => void) | undefined;

	return {
		onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
			captured = callback;
			return () => undefined;
		}),
		push: async (snapshot) => {
			await waitFor(() => expect(captured).toBeDefined());
			act(() => {
				captured?.(snapshot);
			});
		},
	};
}

function installSidebarMatchMedia(overlay: boolean): void {
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: vi.fn((media: string): MediaQueryList => ({
			addEventListener: vi.fn(),
			addListener: vi.fn(),
			dispatchEvent: vi.fn(() => true),
			matches: overlay && media === APP_SIDEBAR_OVERLAY_QUERY,
			media,
			onchange: null,
			removeEventListener: vi.fn(),
			removeListener: vi.fn(),
		})),
	});
}

describe("bucket selection flow", () => {
	installAppTestHooks();

	it("opens an existing bucket from the sidebar switcher", async () => {
		const listPrefix = bucketWelcomeListPrefix();
		const { api, user } = await renderBucketSelectionReady({
			api: { listBuckets: twoBucketList(), listPrefix },
		});

		expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
		expect(await screen.findByText("example-backups-welcome.txt")).toBeInTheDocument();
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.listPrefix).mockClear();
		const pendingPrefix = Promise.withResolvers<Awaited<ReturnType<typeof listPrefix>>>();
		listPrefix.mockImplementationOnce(() => pendingPrefix.promise);

		await user.click(screen.getByLabelText("Open bucket logs"));

		await waitFor(() =>
			expect(
				vi
					.mocked(api.updateTab)
					.mock.calls.some(
						([tab]) =>
							tab.bucket === "logs" &&
							tab.prefix === "" &&
							tab.filterText === "" &&
							tab.sort === undefined &&
							tab.loaded === false &&
							tab.selectedKeys.length === 0 &&
							(tab.selectedRowIds?.length ?? 0) === 0 &&
							(tab.historyBack?.length ?? 0) === 0 &&
							(tab.historyForward?.length ?? 0) === 0,
					),
			).toBe(true),
		);
		await waitFor(() =>
			expect(listPrefix).toHaveBeenLastCalledWith(
				expect.objectContaining({
					connectionId,
					bucket: "logs",
					prefix: "",
				}),
			),
		);
		expect(screen.queryByText("example-backups-welcome.txt")).not.toBeInTheDocument();
		expect(screen.getByText("Loading objects")).toBeVisible();
		expect(screen.getAllByText("Loading prefix.").length).toBeGreaterThan(0);
		await act(async () => {
			pendingPrefix.resolve({
				bucket: "logs",
				prefix: "",
				rows: [
					{
						id: "object:logs/welcome.txt",
						type: "object",
						key: "welcome.txt",
						displayName: "logs-welcome.txt",
						size: 18,
					},
				],
				isTruncated: false,
				loadedCount: 1,
				statusMessage: "End of prefix.",
			});
		});
		expect(await screen.findByText("logs-welcome.txt")).toBeInTheDocument();
		expect(screen.queryByText("example-backups-welcome.txt")).not.toBeInTheDocument();
	});

	it("surfaces bucket selection persistence failures without loading the new bucket", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
		const listBuckets = vi.fn(async () => selectableBuckets("example-backups", "reports"));
		const listPrefix = bucketJsonListPrefix();
		const { api, user } = await renderBucketSelectionReady({
			config: {
				connections: [
					{
						...baseConnection,
						pinnedBuckets: ["example-backups", "reports"],
					},
				],
			},
			api: { listBuckets, listPrefix },
		});
		await screen.findByText("example-backups.json");
		await screen.findByLabelText("Open bucket reports");
		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
		process.on("unhandledRejection", onUnhandled);
		try {
			await user.click(screen.getByLabelText("Open bucket reports"));

			await waitFor(() =>
				expect(api.updateTab).toHaveBeenLastCalledWith(
					expect.objectContaining({
						bucket: "reports",
						prefix: "",
					}),
				),
			);
			expect(
				screen.getAllByText("Bucket selection failed: State store unavailable. Select the bucket again to retry.")
					.length,
			).toBeGreaterThan(0);
			expect(screen.getByText("example-backups.json")).toBeInTheDocument();
			expect(screen.queryByText("reports.json")).not.toBeInTheDocument();
			expect(listPrefix).not.toHaveBeenCalled();
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});

	it("does not load selected buckets after active tab changes during selection", async () => {
		const bucketSelection = Promise.withResolvers<AppState>();
		const initialState = makeState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const listPrefix = bucketWelcomeListPrefix();
		const snapshotPush = captureSnapshotPush();
		const { api, user } = await renderBucketSelectionReady({
			appState: initialState,
			api: {
				listBuckets: twoBucketList(),
				listPrefix,
				onSnapshotChanged: snapshotPush.onSnapshotChanged,
			},
		});

		expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
		await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => bucketSelection.promise);
		listPrefix.mockClear();

		await user.click(screen.getByLabelText("Open bucket logs"));

		await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ bucket: "logs" })));
		await snapshotPush.push(switchedSnapshot);
		await act(async () => {
			bucketSelection.resolve(switchedSnapshot.state);
			await bucketSelection.promise;
		});

		expect(screen.getByLabelText("Browser status")).toHaveTextContent(
			"Bucket selection changed. Select the bucket again to open it.",
		);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
		expect(listPrefix).not.toHaveBeenCalled();
		expect(screen.queryByText("logs-welcome.txt")).not.toBeInTheDocument();
	});

	it("keeps a failed direct selection available to retry and dismisses after acceptance", async () => {
		installSidebarMatchMedia(true);
		const persistence = Promise.withResolvers<AppState>();
		const listPrefix = bucketWelcomeListPrefix();
		const { api, user } = await renderBucketSelectionReady({
			api: { listBuckets: twoBucketList(), listPrefix },
		});

		await screen.findByText("example-backups-welcome.txt");
		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);
		const sidebarTrigger = screen.getByRole("button", { name: "Toggle Sidebar" });
		await user.click(sidebarTrigger);
		const navigation = screen.getByRole("dialog", { name: "Navigation" });
		const logs = within(navigation).getByRole("button", { name: "Open bucket logs" });

		await user.click(logs);

		expect(navigation).toBeInTheDocument();
		expect(logs).toHaveAttribute("aria-busy", "true");
		expect(logs).toHaveAttribute("aria-disabled", "true");
		expect(within(navigation).getByRole("status", { name: "Bucket status: opening" })).toHaveAttribute(
			"data-bucket-status",
			"opening",
		);
		expect(within(navigation).getByRole("status", { name: "Bucket status: opening" })).toHaveAttribute(
			"aria-live",
			"polite",
		);
		expect(screen.getByLabelText("Browser status")).toHaveTextContent("Opening bucket.");

		persistence.reject(new Error("State store unavailable."));
		expect(
			await within(navigation).findByText(
				"Bucket selection failed: State store unavailable. Select the bucket again to retry.",
			),
		).toBeInTheDocument();
		expect(within(navigation).getByRole("status", { name: "Bucket selection status" })).toHaveTextContent(
			"Select the bucket again to retry.",
		);
		expect(navigation).toBeInTheDocument();
		expect(logs).not.toHaveAttribute("aria-busy");
		expect(logs).toHaveFocus();

		await user.click(logs);

		await waitFor(() => expect(navigation).not.toBeInTheDocument());
		expect(sidebarTrigger).toHaveFocus();
		await waitFor(() =>
			expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ bucket: "logs", prefix: "" })),
		);
	});

	it("dismisses Navigation after accepting a context-menu current-tab action", async () => {
		installSidebarMatchMedia(true);
		const listPrefix = bucketJsonListPrefix();
		const { user } = await renderBucketSelectionReady({
			api: { listBuckets: twoBucketList(), listPrefix },
		});
		await screen.findByText("example-backups.json");
		const sidebarTrigger = screen.getByRole("button", { name: "Toggle Sidebar" });
		await user.click(sidebarTrigger);
		const navigation = screen.getByRole("dialog", { name: "Navigation" });
		const logs = within(navigation).getByRole("button", { name: "Open bucket logs" });

		fireEvent.contextMenu(logs, { clientX: 96, clientY: 220 });
		const menu = await screen.findByRole("menu", { name: "Bucket actions for logs" });
		await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

		await waitFor(() => expect(navigation).not.toBeInTheDocument());
		expect(sidebarTrigger).toHaveFocus();
		expect(await screen.findByText("logs.json")).toBeInTheDocument();
	});

	it("keeps Navigation open when a direct selection becomes stale", async () => {
		installSidebarMatchMedia(true);
		const initialState = makeState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const persistence = Promise.withResolvers<AppState>();
		const listPrefix = bucketJsonListPrefix();
		const snapshotPush = captureSnapshotPush();
		const { api, user } = await renderBucketSelectionReady({
			appState: initialState,
			api: {
				listBuckets: twoBucketList(),
				listPrefix,
				onSnapshotChanged: snapshotPush.onSnapshotChanged,
			},
		});
		await screen.findByText("example-backups.json");
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);
		await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
		const navigation = screen.getByRole("dialog", { name: "Navigation" });
		await user.click(within(navigation).getByRole("button", { name: "Open bucket logs" }));

		await snapshotPush.push(switchedSnapshot);
		await act(async () => {
			persistence.resolve(switchedSnapshot.state);
			await persistence.promise;
		});

		expect(navigation).toBeInTheDocument();
		expect(
			await within(navigation).findByText("Bucket selection changed. Select the bucket again to open it."),
		).toBeInTheDocument();
		expect(within(navigation).getByRole("status", { name: "Bucket selection status" })).toHaveTextContent(
			"Select the bucket again to open it.",
		);
	});

	it("leaves wide pending and failure announcements to Browser status", async () => {
		installSidebarMatchMedia(false);
		const persistence = Promise.withResolvers<AppState>();
		const listPrefix = bucketJsonListPrefix();
		const { api, user } = await renderBucketSelectionReady({
			api: { listBuckets: twoBucketList(), listPrefix },
		});
		await screen.findByText("example-backups.json");
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);

		await user.click(screen.getByRole("button", { name: "Open bucket logs" }));

		const openingStatus = screen.getByLabelText("Bucket status: opening");
		expect(openingStatus).not.toHaveAttribute("aria-live");
		expect(openingStatus).toHaveAttribute("role", "img");
		expect(within(screen.getByLabelText("Browser status")).getByText("Opening bucket.")).toHaveAttribute(
			"aria-live",
			"polite",
		);

		persistence.reject(new Error("State store unavailable."));
		await waitFor(() =>
			expect(screen.getByLabelText("Browser status")).toHaveTextContent(
				"Bucket selection failed: State store unavailable. Select the bucket again to retry.",
			),
		);
		expect(screen.queryByRole("status", { name: "Bucket selection status" })).toBeNull();
	});
});
