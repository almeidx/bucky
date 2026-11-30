/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError, RendererSnapshot } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	makeState,
	nextTick,
	renderWithMockApi,
} from "../../../test/appTestHarness.js";
import { chooseSidebarBucketAction } from "./sidebarBucketActionsTestHelpers.js";

type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;

type DeferredBucketList = PromiseWithResolvers<BucketListResult>;
interface SnapshotSwitchRender {
	switchActiveTab: () => void;
}

async function renderStaleStartupBucketDiscovery(): Promise<{
	bucketList: DeferredBucketList;
	switchActiveTab: () => void;
}> {
	const bucketList = Promise.withResolvers<BucketListResult>();
	const listBuckets = vi.fn<BuckyApi["listBuckets"]>(() => bucketList.promise);
	const render = await renderWithSnapshotSwitch(listBuckets);

	await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
	expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();

	return {
		bucketList,
		switchActiveTab: render.switchActiveTab,
	};
}

async function renderStaleExplicitBucketRefresh(): Promise<{
	bucketRefresh: DeferredBucketList;
	switchActiveTab: () => void;
}> {
	const bucketRefresh = Promise.withResolvers<BucketListResult>();
	const listBuckets = vi
		.fn<BuckyApi["listBuckets"]>()
		.mockResolvedValueOnce([bucket("example-backups")])
		.mockImplementationOnce(() => bucketRefresh.promise);
	const render = await renderWithSnapshotSwitch(listBuckets);
	const user = userEvent.setup();

	expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
	await chooseSidebarBucketAction(user, "Refresh buckets");
	await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
	expect(await screen.findByText("Refreshing buckets; current results remain available.")).toBeInTheDocument();

	return {
		bucketRefresh,
		switchActiveTab: render.switchActiveTab,
	};
}

function bucket(name: string): BucketListResult[number] {
	return { name, status: "verified", manuallyPinned: false };
}

async function resolveBucketList(request: DeferredBucketList, buckets: BucketListResult): Promise<void> {
	await act(async () => {
		request.resolve(buckets);
		await request.promise;
	});
}

async function rejectBucketList(request: DeferredBucketList, error: Error): Promise<void> {
	await act(async () => {
		request.reject(error);
		await request.promise.catch(() => undefined);
	});
}

async function expectSwitchedTabVisible(): Promise<void> {
	await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
	expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
}

async function renderWithSnapshotSwitch(listBuckets: BuckyApi["listBuckets"]): Promise<SnapshotSwitchRender> {
	let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
	const initialState = makeState();
	const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
	await renderWithMockApi({
		appState: initialState,
		api: {
			listBuckets,
			onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
				pushSnapshot = callback;
				return () => undefined;
			}),
		},
	});

	await waitFor(() => expect(pushSnapshot).toBeDefined());

	return {
		switchActiveTab: () => {
			act(() => {
				pushSnapshot?.(switchedSnapshot);
			});
		},
	};
}

interface AbsenceExpectation {
	absentLabels: string[];
	absentTexts: string[];
}

function expectAbsent({ absentLabels, absentTexts }: AbsenceExpectation): void {
	for (const label of absentLabels) {
		expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
	}
	for (const text of absentTexts) {
		expect(screen.queryByText(text)).not.toBeInTheDocument();
	}
}

const supersededCases = [
	{
		label: "bucket discovery results",
		shellState: undefined,
		settleStale: async (request: DeferredBucketList): Promise<void> => {
			await resolveBucketList(request, [bucket("stale-startup")]);
		},
		absentLabels: ["Open bucket stale-startup"],
		absentTexts: [],
		freshBucket: "fresh-refresh",
	},
	{
		label: "bucket discovery failures",
		shellState: undefined,
		settleStale: async (request: DeferredBucketList): Promise<void> => {
			await rejectBucketList(request, new Error("Stale bucket discovery failed."));
		},
		absentLabels: [],
		absentTexts: ["Stale bucket discovery failed.", "Bucket discovery failed"],
		freshBucket: "fresh-refresh",
	},
	{
		label: "connection-shell bucket discovery failures",
		shellState: { bucket: undefined, loaded: false },
		settleStale: async (request: DeferredBucketList): Promise<void> => {
			await rejectBucketList(request, new Error("Stale connection-shell discovery failed."));
		},
		absentLabels: [],
		absentTexts: ["Stale connection-shell discovery failed.", "Bucket discovery failed"],
		freshBucket: "fresh-shell",
	},
];

const startupStaleCases = [
	{
		label: "ignores startup bucket discovery",
		settle: async (request: DeferredBucketList): Promise<void> => {
			await resolveBucketList(request, [bucket("example-backups"), bucket("stale-bucket")]);
		},
		absentLabels: ["Open bucket stale-bucket"],
		absentTexts: [],
	},
	{
		label: "does not surface startup bucket discovery failures",
		settle: async (request: DeferredBucketList): Promise<void> => {
			await rejectBucketList(request, new Error("Bucket discovery denied."));
		},
		absentLabels: [],
		absentTexts: ["Bucket discovery denied.", "Bucket discovery failed"],
	},
];

const refreshStaleCases = [
	{
		label: "ignores explicit bucket refreshes",
		settle: async (request: DeferredBucketList): Promise<void> => {
			await resolveBucketList(request, [bucket("example-backups"), bucket("stale-bucket")]);
		},
		absentLabels: ["Open bucket stale-bucket"],
		absentTexts: [],
	},
	{
		label: "does not surface explicit bucket refresh failures",
		settle: async (request: DeferredBucketList): Promise<void> => {
			await rejectBucketList(request, new Error("Bucket discovery denied."));
		},
		absentLabels: [],
		absentTexts: ["Bucket discovery denied.", "Bucket refresh failed"],
	},
];

describe("bucket list flow", () => {
	installAppTestHooks();

	it("shows bucket skeletons with a screen-reader-only loading status", async () => {
		const bucketList = Promise.withResolvers<BucketListResult>();
		const listBuckets = vi.fn(() => bucketList.promise);
		await renderWithMockApi({ api: { listBuckets } });

		expect(await screen.findByText("Loading buckets.")).toHaveClass("sr-only");
		expect(screen.queryByLabelText("Bucket count: 0")).not.toBeInTheDocument();
		expect(document.querySelectorAll('[data-slot="sidebar-menu-skeleton"]')).toHaveLength(3);

		bucketList.resolve([{ name: "example-backups", status: "verified" as const, manuallyPinned: false }]);

		await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
		expect(document.querySelector('[data-slot="sidebar-menu-skeleton"]')).not.toBeInTheDocument();
		expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
		expect(screen.getByRole("list", { name: "Buckets" })).toBeInTheDocument();
		expect(screen.getByLabelText("Bucket count: 1")).toHaveAttribute("role", "status");
	});

	it("shows an actionable empty state after settled discovery", async () => {
		const refreshedBuckets = Promise.withResolvers<BucketListResult>();
		const listBuckets = vi
			.fn()
			.mockResolvedValueOnce([])
			.mockImplementationOnce(() => refreshedBuckets.promise);
		await renderWithMockApi({
			state: { bucket: undefined, loaded: false },
			api: { listBuckets },
		});
		const user = userEvent.setup();

		expect(await screen.findByText("No buckets found")).toBeInTheDocument();
		expect(screen.getByText("If ListBuckets is unavailable, add a bucket by name.")).toBeInTheDocument();
		expect(screen.getByLabelText("Bucket count: 0")).toHaveAttribute("role", "status");
		expect(screen.queryByRole("list", { name: "Buckets" })).not.toBeInTheDocument();

		const emptyState = screen.getByText("No buckets found").closest<HTMLElement>('[data-slot="empty"]');
		expect(emptyState).not.toBeNull();
		await user.click(within(emptyState!).getByRole("button", { name: "Refresh" }));
		expect(await screen.findByText(/Refreshing buckets/u)).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus();

		refreshedBuckets.resolve([]);
		await waitFor(() => expect(screen.getByText("No buckets found")).toBeInTheDocument());

		await user.click(screen.getByRole("button", { name: "Add manual bucket" }));
		expect(await screen.findByRole("dialog", { name: "Manual Bucket" })).toBeInTheDocument();
		expect(screen.getByLabelText("Bucket name")).toHaveFocus();
	});

	it("keeps existing bucket rows visible without skeletons during refresh", async () => {
		const refreshedBuckets = Promise.withResolvers<BucketListResult>();
		const listBuckets = vi
			.fn()
			.mockResolvedValueOnce([{ name: "example-backups", status: "verified" as const, manuallyPinned: false }])
			.mockImplementationOnce(() => refreshedBuckets.promise);
		await renderWithMockApi({ api: { listBuckets } });
		const user = userEvent.setup();

		expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
		await chooseSidebarBucketAction(user, "Refresh buckets");

		expect(await screen.findByText("Refreshing buckets; current results remain available.")).not.toHaveClass("shimmer");
		expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
		expect(document.querySelector('[data-slot="sidebar-menu-skeleton"]')).not.toBeInTheDocument();

		screen.getByLabelText("Open bucket example-backups").focus();
		expect(screen.getByLabelText("Open bucket example-backups")).toHaveFocus();

		refreshedBuckets.resolve([{ name: "logs", status: "verified" as const, manuallyPinned: false }]);

		await waitFor(() =>
			expect(screen.queryByText("Refreshing buckets; current results remain available.")).not.toBeInTheDocument(),
		);
		expect(await screen.findByLabelText("Open bucket logs")).toHaveFocus();
	});

	it("moves focus into the empty state when refresh removes the focused bucket", async () => {
		const refreshedBuckets = Promise.withResolvers<BucketListResult>();
		const listBuckets = vi
			.fn()
			.mockResolvedValueOnce([{ name: "example-backups", status: "verified" as const, manuallyPinned: false }])
			.mockImplementationOnce(() => refreshedBuckets.promise);
		await renderWithMockApi({ api: { listBuckets } });
		const user = userEvent.setup();

		expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
		await chooseSidebarBucketAction(user, "Refresh buckets");
		screen.getByLabelText("Open bucket example-backups").focus();

		refreshedBuckets.resolve([]);

		await waitFor(() => expect(screen.getByText("No buckets found")).toBeInTheDocument());
		expect(screen.getByRole("button", { name: "Add manual bucket" })).toHaveFocus();
	});

	it("does not update the bucket list store after unmounting during bucket discovery", async () => {
		const bucketList = Promise.withResolvers<BucketListResult>();
		const listBuckets = vi.fn(() => bucketList.promise);
		await renderWithMockApi({ api: { listBuckets } });
		const { bucketListStore } = await import("../../../state/bucketListStore.js");

		expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
		expect(bucketListStore.state.bucketListNotice?.kind).toBe("loading");

		cleanup();
		expect(bucketListStore.state).toEqual({ buckets: [] });

		await act(async () => {
			bucketList.resolve([{ manuallyPinned: false, name: "late-bucket", status: "verified" }]);
			await bucketList.promise;
			await nextTick();
		});

		expect(bucketListStore.state).toEqual({ buckets: [] });
	});

	it("shows failed bucket discovery as a visible sidebar status", async () => {
		const discoveryError: NormalizedError = {
			category: "access-denied",
			title: "Access denied",
			message: "Bucket discovery was denied.",
			hint: "Manually pin buckets when ListBuckets is unavailable.",
		};
		await renderWithMockApi({
			api: {
				listBuckets: vi.fn(async () => {
					throw discoveryError;
				}),
			},
		});
		const user = userEvent.setup();

		expect(await screen.findByText("Bucket discovery was denied.")).toBeInTheDocument();
		expect(screen.getByText("Manually pin buckets when ListBuckets is unavailable.")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Add manual bucket" }));
		expect(await screen.findByRole("dialog", { name: "Manual Bucket" })).toBeInTheDocument();
		expect(screen.getByLabelText("Bucket name")).toHaveFocus();
	});

	it("shows failed connection-shell bucket discovery without stale buckets", async () => {
		const listBuckets = vi.fn(async () => {
			throw new Error("ListBuckets is disabled.");
		});
		const { api } = await renderWithMockApi({
			state: {
				bucket: undefined,
				loaded: false,
			},
			api: { listBuckets },
		});

		const failureAlert = await screen.findByRole("alert");

		expect(within(failureAlert).getByText("Bucket discovery failed")).toBeInTheDocument();
		expect(within(failureAlert).getByText("ListBuckets is disabled.")).toBeInTheDocument();
		expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
		expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
		expect(api.listPrefix).not.toHaveBeenCalled();
	});

	it("uses a safe fallback for primitive bucket discovery failures", async () => {
		await renderWithMockApi({
			api: {
				listBuckets: vi.fn(async () => {
					throw "bucket bridge closed unexpectedly";
				}),
			},
		});

		expect(await screen.findByText("Bucket discovery failed.")).toBeInTheDocument();
		expect(screen.queryByText("bucket bridge closed unexpectedly")).not.toBeInTheDocument();
	});

	it("keeps visible buckets when explicit bucket refresh fails", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const listBuckets = vi
			.fn()
			.mockResolvedValueOnce([
				{ name: "example-backups", status: "verified" as const, manuallyPinned: false },
				{ name: "logs", status: "verified" as const, manuallyPinned: false },
			])
			.mockRejectedValueOnce(new Error("Bucket discovery denied."))
			.mockResolvedValueOnce([
				{ name: "example-backups", status: "verified" as const, manuallyPinned: false },
				{ name: "logs", status: "verified" as const, manuallyPinned: false },
			]);
		const { api } = await renderWithMockApi({ api: { listBuckets } });
		const user = userEvent.setup();

		expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
		expect(screen.getByLabelText("Open bucket logs")).toBeInTheDocument();
		process.on("unhandledRejection", onUnhandled);
		try {
			await chooseSidebarBucketAction(user, "Refresh buckets");

			const failureAlert = await screen.findByRole("alert");
			expect(within(failureAlert).getByText("Bucket refresh failed")).toBeInTheDocument();
			expect(within(failureAlert).getByText("Bucket discovery denied.")).toBeInTheDocument();
			expect(failureAlert.closest('[data-slot="sidebar-menu"]')).toBeNull();
			expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
			expect(screen.getByLabelText("Open bucket logs")).toBeInTheDocument();
			expect(api.listBuckets).toHaveBeenCalledTimes(2);
			await user.click(within(failureAlert).getByRole("button", { name: "Retry bucket refresh" }));

			await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
			expect(api.listBuckets).toHaveBeenCalledTimes(3);
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});

	it("keeps the restored active bucket visible when startup bucket discovery fails", async () => {
		const listBuckets = vi.fn(async () => {
			throw new Error("Bucket discovery denied.");
		});
		const listPrefix = vi.fn(async () => ({
			bucket: "example-backups",
			prefix: "",
			rows: [
				{
					id: "object:manifest.json",
					type: "object" as const,
					key: "manifest.json",
					displayName: "manifest.json",
					size: 3481,
				},
			],
			isTruncated: false,
			loadedCount: 1,
			statusMessage: "End of prefix.",
		}));
		const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });

		expect(await screen.findByText("manifest.json")).toBeInTheDocument();
		await waitFor(() => expect(api.listBuckets).toHaveBeenCalledOnce());
		const bucketButton = await screen.findByRole("button", {
			name: "Open bucket example-backups",
		});

		expect(bucketButton).toHaveAttribute("aria-current", "page");
		expect(within(bucketButton).getByText("pinned")).toBeInTheDocument();
		expect(
			within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
				"Bucket status: not verified",
			),
		).toHaveAttribute("data-bucket-status", "unverified");
		expect(screen.getByText("Bucket discovery denied.")).toBeInTheDocument();
	});

	it.each(supersededCases)(
		"ignores superseded $label after a later refresh starts",
		async ({ shellState, settleStale, absentLabels, absentTexts, freshBucket }) => {
			const startupBuckets = Promise.withResolvers<BucketListResult>();
			const refreshBuckets = Promise.withResolvers<BucketListResult>();
			const listBuckets = vi
				.fn()
				.mockImplementationOnce(() => startupBuckets.promise)
				.mockImplementationOnce(() => refreshBuckets.promise);
			await renderWithMockApi({
				...(shellState ? { state: shellState } : {}),
				api: { listBuckets },
			});
			const user = userEvent.setup();

			expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
			await chooseSidebarBucketAction(user, "Refresh buckets");
			await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));

			await settleStale(startupBuckets);

			expectAbsent({ absentLabels, absentTexts });
			expect(screen.getByText("Refreshing buckets.")).toBeInTheDocument();

			await resolveBucketList(refreshBuckets, [bucket(freshBucket)]);

			await waitFor(() => expect(screen.queryByText("Refreshing buckets.")).not.toBeInTheDocument());
			expectAbsent({ absentLabels, absentTexts });
			expect(screen.getByLabelText(`Open bucket ${freshBucket}`)).toBeInTheDocument();
		},
	);

	it.each(startupStaleCases)(
		"$label after active tab snapshot changes",
		async ({ settle, absentLabels, absentTexts }) => {
			const { bucketList, switchActiveTab } = await renderStaleStartupBucketDiscovery();

			switchActiveTab();
			await settle(bucketList);

			await expectSwitchedTabVisible();
			expectAbsent({ absentLabels, absentTexts });
		},
	);

	it.each(refreshStaleCases)(
		"$label after active tab snapshot changes",
		async ({ settle, absentLabels, absentTexts }) => {
			const { bucketRefresh, switchActiveTab } = await renderStaleExplicitBucketRefresh();

			switchActiveTab();
			await settle(bucketRefresh);

			await expectSwitchedTabVisible();
			expectAbsent({ absentLabels, absentTexts });
			expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
		},
	);
});
