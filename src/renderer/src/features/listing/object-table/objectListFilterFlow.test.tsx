/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
	installAppTestHooks,
	makeState,
	nextTick,
	renderWithMockApi,
	makeActiveTabSwitchSnapshot,
	trackUnhandledRejections,
} from "../../../test/appTestHarness.js";
import { loadAllObjectRow, loadAllResult } from "../load-all/objectListPrefixLoadAllFlowTestHelpers.js";

async function renderPendingFilterUpdate() {
	let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
	const filterUpdate = Promise.withResolvers<AppState>();
	const initialState = makeState();
	const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
	const result = await renderWithMockApi({
		appState: initialState,
		api: {
			onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
				pushSnapshot = callback;
				return () => undefined;
			}),
		},
	});
	await screen.findByText("manifest.json");
	vi.mocked(result.api.updateTab).mockClear();
	vi.mocked(result.api.updateTab).mockImplementationOnce(() => filterUpdate.promise);
	return {
		...result,
		filterUpdate,
		initialState,
		pushSnapshot: () => pushSnapshot,
		switchedSnapshot,
	};
}

installAppTestHooks();

const viewStateChangedMessage = "View state changed. Repeat the action to continue.";

const stalePendingFilterCases = [
	{
		name: "does not apply loaded-row filters after active tab changes during persistence",
		settle: async (filterUpdate: PromiseWithResolvers<AppState>) => {
			filterUpdate.resolve(makeState({ filterText: "readme" }));
			await filterUpdate.promise;
		},
		absentAfterSettle: [],
	},
	{
		name: "does not surface filter persistence failures after active tab changes",
		settle: async (filterUpdate: PromiseWithResolvers<AppState>) => {
			filterUpdate.reject(new Error("State store unavailable."));
			await filterUpdate.promise.catch(() => undefined);
		},
		absentAfterSettle: ["Filter update failed: State store unavailable."],
	},
] as const;

describe("object list filter loaded rows flow", () => {
	it("filters immediately and persists only the final draft after the debounce", async () => {
		const { api } = await renderWithMockApi();
		await screen.findByText("manifest.json");

		expect(screen.queryByPlaceholderText("Search current bucket")).not.toBeInTheDocument();
		expect(screen.queryByPlaceholderText("Filter current bucket")).not.toBeInTheDocument();
		expect(screen.getAllByPlaceholderText("Filter loaded rows")).toHaveLength(1);
		expect(screen.getByLabelText("Filter loaded rows")).toBe(screen.getByLabelText("Toolbar filter loaded rows"));

		const filterInput = screen.getByLabelText("Toolbar filter loaded rows");
		const filterUpdate = Promise.withResolvers<AppState>();
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => filterUpdate.promise);
		vi.useFakeTimers();
		try {
			fireEvent.change(filterInput, { target: { value: "r" } });

			expect(filterInput).toHaveValue("r");
			expect(screen.getByText("README.md")).toBeInTheDocument();
			expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
			expect(screen.queryByText("configs")).not.toBeInTheDocument();
			expect(api.updateTab).not.toHaveBeenCalled();

			for (const value of ["re", "rea", "read", "readm"]) {
				fireEvent.change(filterInput, { target: { value } });
			}

			expect(filterInput).toHaveValue("readm");
			expect(api.updateTab).not.toHaveBeenCalled();

			await act(async () => vi.advanceTimersByTimeAsync(200));

			expect(api.updateTab).toHaveBeenCalledTimes(1);
			expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "readm" }));
			expect(filterInput).toHaveValue("readm");

			await act(async () => {
				filterUpdate.resolve(makeState({ filterText: "readm" }));
				await filterUpdate.promise;
			});

			expect(filterInput).toHaveValue("readm");
		} finally {
			vi.useRealTimers();
		}
	});

	it("flushes a pending filter draft on unmount", async () => {
		const { api } = await renderWithMockApi();
		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockClear();
		vi.useFakeTimers();
		try {
			fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
				target: { value: "pending" },
			});

			expect(api.updateTab).not.toHaveBeenCalled();

			await act(async () => cleanup());

			expect(api.updateTab).toHaveBeenCalledTimes(1);
			expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ filterText: "pending" }));
		} finally {
			vi.useRealTimers();
		}
	});

	it("explains zero loaded-row matches and restores filter focus after clearing", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		await screen.findByText("manifest.json");
		const filterInput = screen.getByLabelText("Toolbar filter loaded rows");

		await user.type(filterInput, "missing");

		const emptyTitle = await screen.findByText("No matches in loaded rows");
		const emptyState = emptyTitle.closest<HTMLElement>('[data-slot="empty"]');
		expect(emptyState).not.toBeNull();
		expect(emptyState).toHaveAttribute("aria-atomic", "true");
		expect(emptyState).toHaveAttribute("role", "status");
		expect(within(emptyState!).getByText("Try another filter or clear it.")).toHaveAttribute(
			"data-slot",
			"empty-description",
		);

		const clearFilter = screen.getByRole("button", { name: "Clear loaded rows filter" });
		await user.click(clearFilter);

		await waitFor(() => expect(filterInput).toHaveValue(""));
		expect(filterInput).toHaveFocus();
		expect(screen.queryByRole("button", { name: "Clear loaded rows filter" })).not.toBeInTheDocument();
		expect(screen.getByText("manifest.json")).toBeInTheDocument();
		await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "" })));
	});
});

describe("object list filter load-all flow", () => {
	it("gates partial-prefix filtering behind an explicit load-all action", async () => {
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
			if (request.continuationToken) {
				return loadAllResult({
					rows: [loadAllObjectRow("readme-archive.md", 42)],
					loadedCount: 4,
				});
			}
			return loadAllResult({
				rows: [
					{ id: "prefix:configs/", type: "prefix", key: "configs/", displayName: "configs" },
					loadAllObjectRow("manifest.json", 3481),
					loadAllObjectRow("README.md", 1200),
				],
				continuationToken: "page-2",
				isTruncated: true,
				statusMessage: "Loaded first page.",
			});
		});
		const { api } = await renderWithMockApi({ api: { listPrefix } });
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockClear();
		fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
			target: { value: "readme" },
		});

		expect(screen.queryByText(/Filtering .* loaded rows/u)).not.toBeInTheDocument();
		expect(screen.queryByText("1 / 3")).not.toBeInTheDocument();
		const loadAll = screen.getByRole("button", {
			name: "Load all rows to expand filter results",
		});
		expect(loadAll).toHaveAccessibleDescription(
			"Filter searches loaded rows only. Load all rows to include any remaining matches.",
		);
		expect(api.updateTab).not.toHaveBeenCalled();
		fireEvent.click(loadAll);
		const dialog = await screen.findByRole("dialog", { name: "Load All and Filter" });
		expect(dialog).toBeInTheDocument();
		expect(dialog).toHaveTextContent("Filter: readme");
		expect(screen.getByText(/LIST requests/u)).toBeInTheDocument();
		await user.click(within(dialog).getByRole("button", { name: "Load all and filter" }));

		await waitFor(() =>
			expect(listPrefix).toHaveBeenLastCalledWith(
				expect.objectContaining({
					bucket: "example-backups",
					continuationToken: "page-2",
					prefix: "",
				}),
			),
		);
		expect(screen.getByText("readme-archive.md")).toBeInTheDocument();
		expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Load all rows to expand filter results" })).not.toBeInTheDocument();
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "readme" })),
		);
	});
});

describe("object list filter persistence flow", () => {
	it("surfaces filter persistence failures without unhandled rejection", async () => {
		const { api } = await renderWithMockApi();

		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
		const rejections = trackUnhandledRejections();
		try {
			const filterInput = screen.getByLabelText("Toolbar filter loaded rows");
			fireEvent.change(filterInput, {
				target: { value: "readme" },
			});

			expect(filterInput).toHaveValue("readme");

			await waitFor(() =>
				expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "readme" })),
			);
			expect(screen.getAllByText("Filter update failed: State store unavailable.").length).toBeGreaterThan(0);
			expect(filterInput).toHaveValue("");
			expect(screen.getByText("manifest.json")).toBeInTheDocument();
			await nextTick();
			expect(rejections.unhandled).toEqual([]);
		} finally {
			rejections.stop();
		}
	});

	it.each(stalePendingFilterCases)("$name", async ({ absentAfterSettle, settle }) => {
		const { api, filterUpdate, pushSnapshot, switchedSnapshot } = await renderPendingFilterUpdate();

		fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
			target: { value: "readme" },
		});

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "readme" })),
		);
		await waitFor(() => expect(pushSnapshot()).toBeDefined());
		act(() => {
			pushSnapshot()?.(switchedSnapshot);
		});
		await act(async () => {
			await settle(filterUpdate);
		});

		expect(await screen.findByText(viewStateChangedMessage)).toBeInTheDocument();
		for (const text of absentAfterSettle) {
			expect(screen.queryByText(text)).not.toBeInTheDocument();
		}
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
		expect(api.updateTab).toHaveBeenCalledTimes(1);
	});
});
