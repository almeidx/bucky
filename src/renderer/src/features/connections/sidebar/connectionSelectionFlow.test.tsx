/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, ConnectionId, RendererSnapshot } from "../../../../../shared/types.js";
import {
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	makeSnapshot,
	makeState,
	nextTick,
	renderWithMockApi,
} from "../../../test/appTestHarness.js";
import { chooseSidebarBucketAction } from "../../buckets/sidebar/sidebarBucketActionsTestHelpers.js";
import { APP_SIDEBAR_OVERLAY_QUERY } from "../../workspace/AppShell.js";

const archiveConnectionId = "conn_archive" as ConnectionId;

type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;

function twoConnectionConfig(): RendererSnapshot["config"]["connections"] {
	const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
	return [
		baseConnection,
		{
			...baseConnection,
			id: archiveConnectionId,
			displayName: "Archive Account",
			provider: "custom",
			endpoint: "https://objects.example.test",
			region: "us-west-2",
			maskedAccessKeyId: "ARCH...TEST",
		},
	];
}

function primaryBuckets(): BucketListResult {
	return [{ name: "example-backups", status: "verified", manuallyPinned: false }];
}

function archiveBuckets(): BucketListResult {
	return [{ name: "archive", status: "verified", manuallyPinned: false }];
}

function selectedArchiveConnectionState(initialState: AppState): AppState {
	return {
		...initialState,
		tabs: [
			{
				...initialState.tabs[0]!,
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
			},
		],
	};
}

async function clickArchiveConnection(user: UserEvent): Promise<void> {
	await user.click(screen.getByRole("button", { name: "Select connection Archive Account" }));
}

function routedListBuckets(): Mock<BuckyApi["listBuckets"]> {
	return vi.fn<BuckyApi["listBuckets"]>(async (id) =>
		id === archiveConnectionId ? archiveBuckets() : primaryBuckets(),
	);
}

function stubSidebarOverlayMatchMedia(): void {
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: vi.fn<(media: string) => MediaQueryList>((media) => ({
			addEventListener: vi.fn<() => void>(),
			addListener: vi.fn<() => void>(),
			dispatchEvent: vi.fn<() => boolean>(() => true),
			matches: media === APP_SIDEBAR_OVERLAY_QUERY,
			media,
			onchange: null,
			removeEventListener: vi.fn<() => void>(),
			removeListener: vi.fn<() => void>(),
		})),
	});
}

describe("connection selection flow", () => {
	installAppTestHooks();

	it("surfaces connection switch persistence failures without replacing the current listing", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const listBuckets = routedListBuckets();
		const { api } = await renderWithMockApi({
			config: { connections: twoConnectionConfig() },
			api: { listBuckets },
		});
		const user = userEvent.setup();
		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockClear();
		listBuckets.mockClear();
		const persistence = Promise.withResolvers<AppState>();
		vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);
		process.on("unhandledRejection", onUnhandled);
		try {
			const archiveConnection = screen.getByRole("button", {
				name: "Select connection Archive Account",
			});
			await clickArchiveConnection(user);

			await waitFor(() =>
				expect(api.updateTab).toHaveBeenLastCalledWith(
					expect.objectContaining({
						connectionId: archiveConnectionId,
						bucket: undefined,
						prefix: "",
					}),
				),
			);
			expect(archiveConnection).toHaveAttribute("aria-busy", "true");
			expect(within(archiveConnection).getByRole("status")).toHaveTextContent("Switching");
			expect(screen.getByText("manifest.json")).toBeInTheDocument();
			persistence.reject(new Error("State store unavailable."));
			await waitFor(() =>
				expect(screen.getAllByText("Connection switch failed: State store unavailable.").length).toBeGreaterThan(0),
			);
			expect(screen.getByText("manifest.json")).toBeInTheDocument();
			expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
			expect(listBuckets).not.toHaveBeenCalled();
			expect(archiveConnection).toHaveFocus();
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});

	it("does not load selected connection buckets after active tab changes during selection", async () => {
		let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
		const connectionSelection = Promise.withResolvers<AppState>();
		const initialState = makeState();
		const connections = twoConnectionConfig();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		switchedSnapshot.config = {
			...switchedSnapshot.config,
			connections,
		};
		const listBuckets = routedListBuckets();
		const { api } = await renderWithMockApi({
			appState: initialState,
			config: { connections },
			api: {
				listBuckets,
				onSnapshotChanged: vi.fn((callback) => {
					pushSnapshot = callback;
					return () => undefined;
				}),
			},
		});
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		await screen.findByLabelText("Open bucket example-backups");
		await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => connectionSelection.promise);
		listBuckets.mockClear();

		await clickArchiveConnection(user);

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					connectionId: archiveConnectionId,
					bucket: undefined,
					prefix: "",
				}),
			),
		);
		await waitFor(() => expect(pushSnapshot).toBeDefined());
		act(() => {
			pushSnapshot?.(switchedSnapshot);
		});
		await act(async () => {
			connectionSelection.resolve(selectedArchiveConnectionState(initialState));
			await connectionSelection.promise;
		});

		expect(
			await screen.findByText("Connection selection changed. Select the connection again to open it."),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
		expect(api.updateTab).toHaveBeenCalledTimes(1);
		expect(listBuckets).not.toHaveBeenCalled();
		expect(screen.queryByLabelText("Open bucket archive")).not.toBeInTheDocument();
	});

	it("ignores stale bucket discovery after switching connections", async () => {
		const stalePrimaryBuckets = Promise.withResolvers<BucketListResult>();
		let primaryBucketCalls = 0;
		const listBuckets = vi.fn<BuckyApi["listBuckets"]>((id) => {
			if (id === archiveConnectionId) {
				return Promise.resolve(archiveBuckets());
			}
			primaryBucketCalls += 1;
			if (primaryBucketCalls === 1) {
				return Promise.resolve(primaryBuckets());
			}
			return stalePrimaryBuckets.promise;
		});
		const { api } = await renderWithMockApi({
			config: { connections: twoConnectionConfig() },
			api: { listBuckets },
		});
		const user = userEvent.setup();

		expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
		await chooseSidebarBucketAction(user, "Refresh buckets");
		await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
		vi.mocked(api.updateTab).mockClear();

		await clickArchiveConnection(user);

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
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
				}),
			),
		);
		await waitFor(() => expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument());
		expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();
		await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(archiveConnectionId));

		stalePrimaryBuckets.resolve(primaryBuckets());

		await waitFor(() => expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument());
		expect(screen.getByLabelText("Open bucket archive")).toBeInTheDocument();
	});

	it("keeps pending, discovery failure, retry, and bucket handoff visible in Navigation", async () => {
		stubSidebarOverlayMatchMedia();
		const initialState = makeState();
		const switchPersistence = Promise.withResolvers<AppState>();
		const firstArchiveDiscovery = Promise.withResolvers<BucketListResult>();
		let archiveDiscoveryCount = 0;
		const listBuckets = vi.fn(async (connectionId) => {
			if (connectionId !== archiveConnectionId) {
				return primaryBuckets();
			}
			archiveDiscoveryCount += 1;
			return archiveDiscoveryCount === 1 ? firstArchiveDiscovery.promise : archiveBuckets();
		});
		const { api } = await renderWithMockApi({
			appState: initialState,
			config: { connections: twoConnectionConfig() },
			api: { listBuckets },
		});
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => switchPersistence.promise);
		const sidebarTrigger = screen.getByRole("button", { name: "Toggle Sidebar" });
		await user.click(sidebarTrigger);
		const navigation = screen.getByRole("dialog", { name: "Navigation" });
		const archiveConnection = within(navigation).getByRole("button", {
			name: "Select connection Archive Account",
		});
		await user.click(archiveConnection);

		expect(navigation).toBeInTheDocument();
		await waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());
		expect(await within(navigation).findByText("Switching")).toBeInTheDocument();
		expect(archiveConnection).toHaveAttribute("aria-busy", "true");
		expect(within(archiveConnection).getByRole("status")).toHaveTextContent("Switching");
		expect(screen.getByText("manifest.json")).toBeInTheDocument();

		switchPersistence.resolve(selectedArchiveConnectionState(initialState));
		expect(await within(navigation).findByText("Loading buckets.")).toBeInTheDocument();
		expect(archiveConnection).not.toHaveAttribute("aria-busy", "true");

		firstArchiveDiscovery.reject(new Error("Bucket discovery denied."));
		const failure = await within(navigation).findByRole("alert");
		expect(within(failure).getByText("Bucket discovery failed")).toBeInTheDocument();
		expect(within(failure).getByText("Bucket discovery denied.")).toBeInTheDocument();
		await user.click(within(failure).getByRole("button", { name: "Retry bucket refresh" }));

		const archiveBucket = await within(navigation).findByRole("button", {
			name: "Open bucket archive",
		});
		await user.click(archiveBucket);

		await waitFor(() => expect(navigation).not.toBeInTheDocument());
		expect(sidebarTrigger).toHaveFocus();
		await waitFor(() =>
			expect(api.listPrefix).toHaveBeenCalledWith(
				expect.objectContaining({ bucket: "archive", connectionId: archiveConnectionId }),
			),
		);
	});
});
