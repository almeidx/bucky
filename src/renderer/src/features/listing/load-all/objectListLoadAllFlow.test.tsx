/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { ObjectRow, RendererSnapshot } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	renderWithMockApi,
	makeActiveTabSwitchSnapshot,
	makeState,
} from "../../../test/appTestHarness.js";
import {
	confirmLoadAllRows,
	loadAllBucketName,
	loadAllObjectRow,
	loadAllResult,
	loadAllRowsDialogName,
	openLoadAllRowsDialog,
	type ListPrefixResult,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";

type SnapshotListener = (snapshot: RendererSnapshot) => void;

const staleLoadAllContextMessage = "Load all context changed. Open the load-all action again to continue.";

async function renderStaleLoadAllContinuationHarness({ firstPageRows }: { firstPageRows: ObjectRow[] }): Promise<{
	api: BuckyApi;
	listPrefix: BuckyApi["listPrefix"];
	nextPage: PromiseWithResolvers<ListPrefixResult>;
	switchActiveTab: () => Promise<void>;
}> {
	let pushSnapshot: SnapshotListener | undefined;
	const nextPage = Promise.withResolvers<ListPrefixResult>();
	const initialState = makeState();
	const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
	const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
		if (request.continuationToken) {
			return nextPage.promise;
		}
		return loadAllResult({
			rows: firstPageRows,
			continuationToken: "page-2",
			isTruncated: true,
			loadedCount: firstPageRows.length,
			statusMessage: "Loaded first page.",
		});
	});
	const { api } = await renderWithMockApi({
		appState: initialState,
		api: {
			listPrefix,
			onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
				pushSnapshot = callback;
				return () => undefined;
			}),
		},
	});

	return {
		api,
		listPrefix,
		nextPage,
		switchActiveTab: async () => {
			await waitFor(() => expect(pushSnapshot).toBeDefined());
			act(() => {
				pushSnapshot?.(switchedSnapshot);
			});
		},
	};
}

installAppTestHooks();

type StaleNextPage = PromiseWithResolvers<ListPrefixResult>;

const staleContinuationCases = [
	{
		name: "does not surface load-all failures after active tab changes during listing",
		firstPageRows: [loadAllObjectRow("a.bin", 1)],
		firstRowText: "a.bin",
		clearUpdateTab: false,
		trigger: async (user: UserEvent) => {
			await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));
		},
		settle: async (nextPage: StaleNextPage) => {
			nextPage.reject(new Error("Late load-all failure."));
			await nextPage.promise.catch(() => undefined);
		},
		absentAfterSettle: ["Late load-all failure."],
	},
	{
		name: "does not apply load-all sorts after active tab changes during listing",
		firstPageRows: [loadAllObjectRow("b.bin", 2), loadAllObjectRow("a.bin", 1)],
		firstRowText: "b.bin",
		clearUpdateTab: true,
		trigger: async (user: UserEvent) => {
			await user.click(screen.getByRole("button", { name: "Sort by Size, ascending" }));
			const dialog = await screen.findByRole("dialog", { name: "Load All and Sort" });
			await user.click(within(dialog).getByRole("button", { name: "Load all and sort" }));
		},
		settle: async (nextPage: StaleNextPage) => {
			nextPage.resolve({
				...loadAllResult({
					rows: [loadAllObjectRow("z-final.bin", 10)],
					loadedCount: 3,
				}),
				statusMessage: "End of prefix.",
			});
			await nextPage.promise;
		},
		absentAfterSettle: ["z-final.bin"],
	},
] as const;

describe("object list prefix load-all continuation", () => {
	it("loads every page before applying a complete sort on partial prefixes", async () => {
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
			if (request.continuationToken) {
				return loadAllResult({ rows: [loadAllObjectRow("z-final.bin", 10)], loadedCount: 4 });
			}
			return loadAllResult({
				rows: [loadAllObjectRow("b.bin", 2), loadAllObjectRow("a.bin", 1)],
				continuationToken: "page-2",
				isTruncated: true,
				statusMessage: "Loaded first page.",
			});
		});
		const { api } = await renderWithMockApi({ api: { listPrefix } });
		const user = userEvent.setup();

		await screen.findByText("b.bin");
		vi.mocked(api.updateTab).mockClear();

		await user.click(screen.getByRole("button", { name: "Sort by Size, ascending" }));
		expect(await screen.findByText("Load All and Sort")).toBeInTheDocument();
		expect(api.updateTab).not.toHaveBeenCalledWith(expect.objectContaining({ sort: expect.anything() }));

		await user.click(screen.getByRole("button", { name: "Load all and sort" }));

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					sort: { column: "size", direction: "asc", complete: true },
				}),
			),
		);
		expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ continuationToken: "page-2" }));
	});

	it("keeps multi-page load-all progress visible between continuation pages", async () => {
		const finalPage = Promise.withResolvers<ListPrefixResult>();
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
			if (request.continuationToken === "page-3") {
				return finalPage.promise;
			}
			if (request.continuationToken === "page-2") {
				return loadAllResult({
					rows: [loadAllObjectRow("page-two.log", 2)],
					continuationToken: "page-3",
					isTruncated: true,
					loadedCount: 4,
					statusMessage: "Loaded second page.",
				});
			}
			return loadAllResult({
				rows: [
					loadAllObjectRow("first-page.log"),
					loadAllObjectRow("first-page-2.log"),
					loadAllObjectRow("first-page-3.log"),
				],
				continuationToken: "page-2",
				isTruncated: true,
				statusMessage: "Loaded first page.",
			});
		});
		await renderWithMockApi({ api: { listPrefix } });
		const user = userEvent.setup();

		expect(await screen.findByText("first-page.log")).toBeInTheDocument();
		await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));

		await waitFor(() =>
			expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ continuationToken: "page-3" })),
		);
		expect(await screen.findByText("Loading all rows (4 loaded).")).toBeInTheDocument();
		expect(screen.getByText("page-two.log")).toBeInTheDocument();

		await act(async () => {
			finalPage.resolve(loadAllResult({ rows: [loadAllObjectRow("final-page.log", 3)], loadedCount: 5 }));
			await finalPage.promise;
		});

		expect(await screen.findByText("final-page.log")).toBeInTheDocument();
		expect(screen.getByText("End of prefix.")).toBeInTheDocument();
	});

	it("does not issue load-all requests when a truncated page has no continuation token", async () => {
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () =>
			loadAllResult({
				rows: [loadAllObjectRow("first-page.log")],
				isTruncated: true,
				statusMessage: "Loaded first page.",
			}),
		);
		await renderWithMockApi({ api: { listPrefix } });
		const user = userEvent.setup();

		expect(await screen.findByText("first-page.log")).toBeInTheDocument();
		expect(screen.queryByText(/Showing .* loaded rows/u)).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Load all rows" })).toBeInTheDocument();

		const dialog = await openLoadAllRowsDialog(user);
		await confirmLoadAllRows(user, dialog);

		await waitFor(() => expect(screen.queryByRole("dialog", { name: loadAllRowsDialogName })).not.toBeInTheDocument());
		expect(listPrefix).toHaveBeenCalledTimes(1);
		expect(screen.getByText("first-page.log")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Cancel load all rows" })).not.toBeInTheDocument();
	});
});

describe("object list prefix load-all context guards", () => {
	it("ignores stale load-all responses after a direct path jump", async () => {
		const nextPage = Promise.withResolvers<ListPrefixResult>();
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
			if (request.continuationToken) {
				return nextPage.promise;
			}
			return loadAllResult({
				rows: [loadAllObjectRow("a.bin")],
				continuationToken: "page-2",
				isTruncated: true,
				statusMessage: "Loaded first page.",
			});
		});
		const directJump = vi.fn<BuckyApi["directJump"]>(async () => ({
			bucket: loadAllBucketName,
			prefix: "logs/",
			treatedAs: "prefix" as const,
			rows: loadAllResult({
				prefix: "logs/",
				rows: [loadAllObjectRow("logs/run.log", 32, "logs/")],
			}),
		}));
		await renderWithMockApi({ api: { directJump, listPrefix } });
		const user = userEvent.setup();

		await screen.findByText("a.bin");
		await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));
		await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
		await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

		expect(await screen.findByText("run.log")).toBeInTheDocument();
		expect(directJump).toHaveBeenCalledWith(connectionId, loadAllBucketName, "logs/");
		expect(screen.queryByRole("button", { name: "Cancel load all rows" })).not.toBeInTheDocument();
		await act(async () => {
			nextPage.resolve(loadAllResult({ rows: [loadAllObjectRow("d.bin", 4)] }));
			await nextPage.promise;
		});

		expect(screen.queryByText("d.bin")).not.toBeInTheDocument();
		expect(screen.queryByText(staleLoadAllContextMessage)).not.toBeInTheDocument();
		expect(screen.getByText("run.log")).toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
	});

	it("does not start load-all from stale dialogs after active tab changes", async () => {
		const { listPrefix, switchActiveTab } = await renderStaleLoadAllContinuationHarness({
			firstPageRows: [loadAllObjectRow("a.bin", 1)],
		});
		const user = userEvent.setup();

		await screen.findByText("a.bin");
		const dialog = await openLoadAllRowsDialog(user);
		vi.mocked(listPrefix).mockClear();

		await switchActiveTab();
		await confirmLoadAllRows(user, dialog);

		expect(await screen.findByText(staleLoadAllContextMessage)).toBeInTheDocument();
		expect(listPrefix).not.toHaveBeenCalled();
		expect(screen.queryByText("z-final.bin")).not.toBeInTheDocument();
	});

	it.each(staleContinuationCases)(
		"$name",
		async ({ absentAfterSettle, clearUpdateTab, firstPageRows, firstRowText, settle, trigger }) => {
			const { api, listPrefix, nextPage, switchActiveTab } = await renderStaleLoadAllContinuationHarness({
				firstPageRows: [...firstPageRows],
			});
			const user = userEvent.setup();

			await screen.findByText(firstRowText);
			if (clearUpdateTab) {
				vi.mocked(api.updateTab).mockClear();
			}
			await trigger(user);
			await waitFor(() =>
				expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ continuationToken: "page-2" })),
			);

			await switchActiveTab();
			await act(async () => {
				await settle(nextPage);
			});

			expect(await screen.findByText(staleLoadAllContextMessage)).toBeInTheDocument();
			expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
			for (const text of absentAfterSettle) {
				expect(screen.queryByText(text)).not.toBeInTheDocument();
			}
			expect(api.updateTab).not.toHaveBeenCalledWith(
				expect.objectContaining({
					sort: { column: "size", direction: "asc", complete: true },
				}),
			);
		},
	);
});
