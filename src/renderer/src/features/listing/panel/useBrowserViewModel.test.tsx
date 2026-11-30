/* @vitest-environment happy-dom */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionMetadata, TabId } from "../../../../../shared/types.js";
import { clearFilterDraft, setFilterDraft } from "../../../state/filterDraftStore.js";
import { setNavigationRowId } from "../../../state/objectListFocusStore.js";
import { type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeConnectionSnapshot } from "../../../test/connectionSnapshotTestFixtures.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import {
	browserConnection,
	browserObjectPage,
	browserTab,
	browserViewObjectRows,
} from "./browserViewModelTestHelpers.js";
import { getVisibleObjectRows, useBrowserViewModel } from "./useBrowserViewModel.js";

type BrowserViewModel = ReturnType<typeof useBrowserViewModel>;

describe("useBrowserViewModel", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("selects browser view model inputs from stores", () => {
		const focusedRowId = "object:alpha.txt";
		const connection = browserConnection({ bucketRegions: { "example-backups": "eu-west-1" } });
		const tab = browserTab({
			filterText: "text",
			selectedRowIds: [focusedRowId],
			sort: { column: "name", direction: "asc", complete: true },
		});
		setRendererSnapshot(makeConnectionSnapshot(connection, tab));
		setObjectPage(browserObjectPage(browserViewObjectRows()));
		render(<BrowserViewModelProbe />);

		expect(readProbe()).toEqual({
			activeConnectionId: connection.id,
			activeRowElementId: objectRowElementId(focusedRowId),
			browserStatusLocation: "AWS · eu-west-1",
			navigationRowId: focusedRowId,
			selectedRowIds: [focusedRowId],
			selectedRows: [focusedRowId],
			tableSort: { column: "name", direction: "asc" },
			visibleRows: ["object:alpha.txt", "object:beta.txt"],
		});
	});

	it("falls back to the connection region and the first visible navigation row", () => {
		setNavigationRowId("object:beta.txt");
		const model = modelFor({
			tab: browserTab({ bucket: "logs", filterText: "gamma", selectedKeys: ["beta.txt"] }),
			page: browserObjectPage(browserViewObjectRows()),
		});

		expect(model.browserStatusLocation).toBe("AWS · us-east-1");
		expect(model.selectedRows.map((row) => row.id)).toEqual(["object:beta.txt"]);
		expect(model.visibleRows.map((row) => row.id)).toEqual(["object:gamma.json"]);
		expect(model.activeRowElementId).toBe(objectRowElementId("object:gamma.json"));
		expect(model.navigationRowId).toBe("object:gamma.json");
	});

	it("omits connection-derived values when the active tab has no matching connection", () => {
		setNavigationRowId("object:beta.txt");
		const model = modelFor({ connections: [], page: browserObjectPage(browserViewObjectRows()) });

		expect(model.activeConnection).toBeUndefined();
		expect(model.browserStatusLocation).toBeUndefined();
		expect(model.navigationRowId).toBe("object:beta.txt");
	});

	describe("empty state", () => {
		it("presents an unbound tab with its existing status and sidebar guidance", () => {
			expect(
				modelFor({
					tab: browserTab({ bucket: undefined, connectionId: undefined }),
					page: browserObjectPage([], { status: "Choose a connection." }),
				}).emptyState,
			).toEqual({
				description: "Select a connection in the sidebar to browse its buckets and objects.",
				kind: "unbound",
				title: "Choose a connection.",
			});
		});

		it("keeps connection-shell guidance distinct from its operational status", () => {
			const model = modelFor({
				tab: browserTab({ bucket: undefined }),
				page: browserObjectPage([], { status: "List failed." }),
			});

			expect(model.emptyState).toEqual({
				description: "Choose a bucket from Navigation to browse its objects.",
				kind: "prefix",
			});
			expect(model.canRefreshEmptyState).toBe(false);
		});

		it.each<{ name: string; page: Partial<ObjectPageState>; canRefresh: boolean }>([
			{ name: "a listing that was never loaded", page: { status: "Refresh to load." }, canRefresh: true },
			{ name: "a failed listing", page: { status: "List failed." }, canRefresh: true },
			{ name: "a refresh in flight", page: { loading: true, status: "Refreshing objects." }, canRefresh: true },
			{ name: "an empty prefix", page: { status: "End of prefix." }, canRefresh: false },
			{ name: "another load in flight", page: { loading: true, status: "Loading..." }, canRefresh: false },
		])("offers the empty-state refresh for $name: $canRefresh", ({ page, canRefresh }) => {
			expect(modelFor({ page: browserObjectPage([], page) }).canRefreshEmptyState).toBe(canRefresh);
		});

		it("labels the empty-state refresh as a first load or a retry", () => {
			expect(modelFor({ page: browserObjectPage([], { status: "Refresh to load." }) }).emptyRefreshLabel).toBe(
				"Refresh to load",
			);
			expect(modelFor({ page: browserObjectPage([], { status: "List failed." }) }).emptyRefreshLabel).toBe(
				"Retry refresh",
			);
		});

		it("distinguishes no loaded-row filter matches from a genuinely empty prefix", () => {
			expect(
				modelFor({ tab: browserTab({ filterText: "missing" }), page: browserObjectPage(browserViewObjectRows()) })
					.emptyState,
			).toEqual({
				description: "Try another filter or clear it.",
				kind: "filtered",
				title: "No matches in loaded rows",
			});
		});

		it("describes an empty prefix by its status even while a filter is set", () => {
			expect(
				modelFor({
					tab: browserTab({ filterText: "missing" }),
					page: browserObjectPage([], { status: "End of prefix." }),
				}).emptyState,
			).toEqual({ description: "End of prefix.", kind: "prefix" });
		});
	});

	it("memoizes the model until a source input changes", () => {
		const connection = browserConnection();
		const tab = browserTab();
		const models: BrowserViewModel[] = [];
		setRendererSnapshot(makeConnectionSnapshot(connection, tab));
		setObjectPage(browserObjectPage(browserViewObjectRows()));

		render(<BrowserViewModelMemoProbe onModel={(model) => models.push(model)} />);
		const initialModel = models.at(-1)!;

		const initialCaptureCount = models.length;
		fireEvent.click(screen.getByRole("button", { name: "Rerender probe" }));
		expect(models).toHaveLength(initialCaptureCount + 1);
		expect(models.at(-1)).toBe(initialModel);

		act(() => setFilterDraft(tab.id, "gamma"));
		const draftModel = models.at(-1)!;
		expect(draftModel).not.toBe(initialModel);
		expect(draftModel.visibleRows.map((row) => row.id)).toEqual(["object:gamma.json"]);

		const draftCaptureCount = models.length;
		fireEvent.click(screen.getByRole("button", { name: "Rerender probe" }));
		expect(models).toHaveLength(draftCaptureCount + 1);
		expect(models.at(-1)).toBe(draftModel);

		act(() => {
			setObjectPage(browserObjectPage(browserViewObjectRows().slice(0, 2)));
		});
		expect(models.at(-1)).not.toBe(draftModel);
	});

	it("shares one sort across rendering, event reads, focus, selection, and status changes", () => {
		const connection = browserConnection();
		const tab = browserTab({
			filterText: "text",
			sort: { column: "name", direction: "asc", complete: true },
		});
		const rows = browserViewObjectRows();
		const models: BrowserViewModel[] = [];
		setRendererSnapshot(makeConnectionSnapshot(connection, tab));
		setObjectPage(browserObjectPage(rows));
		const sortCalls = vi.spyOn(Array.prototype, "toSorted");
		render(<BrowserViewModelCapture onModel={(model) => models.push(model)} />);
		const initial = models.at(-1)!;
		expect(getVisibleObjectRows()).toBe(initial.visibleRows);

		act(() => setNavigationRowId("object:beta.txt"));
		expect(models.at(-1)?.navigationRowId).toBe("object:beta.txt");
		expect(models.at(-1)?.selectedRows).toBe(initial.selectedRows);
		expect(models.at(-1)?.selectedRowIdSet).toBe(initial.selectedRowIdSet);
		expect(models.at(-1)?.visibleRows).toBe(initial.visibleRows);

		act(() =>
			setRendererSnapshot(
				makeConnectionSnapshot(connection, {
					...tab,
					selectedRowIds: ["object:alpha.txt"],
					sort: { ...tab.sort!, complete: false },
				}),
			),
		);
		const selected = models.at(-1)!;
		expect(selected.selectedRows.map((row) => row.id)).toEqual(["object:alpha.txt"]);
		expect(selected.visibleRows).toBe(initial.visibleRows);

		act(() => setObjectPage((page) => ({ ...page, loading: true, status: "Loading more objects." })));
		expect(models.at(-1)?.emptyState.description).toBe("Loading more objects.");
		expect(models.at(-1)?.selectedRows).toBe(selected.selectedRows);
		expect(models.at(-1)?.selectedRowIdSet).toBe(selected.selectedRowIdSet);
		expect(models.at(-1)?.visibleRows).toBe(initial.visibleRows);
		expect(getVisibleObjectRows()).toBe(initial.visibleRows);
		expect(sortCalls).toHaveBeenCalledTimes(1);
	});

	it("reads current tab, rows, and draft values before React commits", () => {
		const connection = browserConnection();
		const tab = browserTab({
			filterText: "alpha",
			sort: { column: "name", direction: "asc", complete: true },
		});
		const models: BrowserViewModel[] = [];
		setRendererSnapshot(makeConnectionSnapshot(connection, tab));
		setObjectPage(browserObjectPage(browserViewObjectRows()));
		render(<BrowserViewModelCapture onModel={(model) => models.push(model)} />);
		const initial = models.at(-1)!.visibleRows;

		act(() => {
			setFilterDraft(tab.id, "gamma");
			expect(getVisibleObjectRows().map((row) => row.id)).toEqual(["object:gamma.json"]);
			expect(getVisibleObjectRows()).not.toBe(initial);
		});
		expect(getVisibleObjectRows()).toBe(models.at(-1)?.visibleRows);

		act(() => {
			setFilterDraft(tab.id, "");
			expect(getVisibleObjectRows()).toHaveLength(3);
		});
		expect(getVisibleObjectRows()).toBe(models.at(-1)?.visibleRows);

		const nextTab = browserTab({ id: "tab-2" as TabId, filterText: "beta", sort: tab.sort });
		act(() => {
			setRendererSnapshot(makeConnectionSnapshot(connection, nextTab));
			expect(getVisibleObjectRows().map((row) => row.id)).toEqual(["object:beta.txt"]);
		});
		expect(getVisibleObjectRows()).toBe(models.at(-1)?.visibleRows);

		act(() => {
			setObjectPage(browserObjectPage(browserViewObjectRows().slice(1)));
			expect(getVisibleObjectRows()).toEqual([]);
		});
		expect(models.at(-1)?.emptyState.kind).toBe("filtered");
		expect(models.at(-1)?.navigationRowId).toBeUndefined();

		act(() => {
			setRendererSnapshot(makeConnectionSnapshot(connection, tab));
			clearFilterDraft();
			expect(getVisibleObjectRows().map((row) => row.id)).toEqual(["object:alpha.txt"]);
		});
		expect(getVisibleObjectRows()).toBe(models.at(-1)?.visibleRows);

		act(() => setRendererSnapshot(undefined));
		expect(getVisibleObjectRows()).toBe(models.at(-1)?.visibleRows);
		expect(models.at(-1)?.navigationRowId).toBeUndefined();
		expect(models.at(-1)?.emptyState.kind).toBe("unbound");
	});

	it("reuses a large listing and selection while focus and page status change", () => {
		const rows = Array.from({ length: 10_000 }, (_, index) => ({
			id: `object:report-${10_000 - index}.json`,
			key: `report-${10_000 - index}.json`,
			displayName: `report-${10_000 - index}.json`,
			type: "object" as const,
		}));
		const connection = browserConnection();
		const tab = browserTab({
			filterText: "report",
			selectedRowIds: rows.map((row) => row.id),
			sort: { column: "name", direction: "asc", complete: true },
		});
		const models: BrowserViewModel[] = [];
		setRendererSnapshot(makeConnectionSnapshot(connection, tab));
		setObjectPage(browserObjectPage(rows));
		const filterCalls = vi.spyOn(rows, "filter");
		const sortCalls = vi.spyOn(Array.prototype, "toSorted");
		render(<BrowserViewModelCapture onModel={(model) => models.push(model)} />);
		const initial = models.at(-1)!;
		expect(initial.visibleRows[0]?.id).toBe("object:report-1.json");
		expect(initial.selectedRows).toHaveLength(10_000);
		const initialFilterCalls = filterCalls.mock.calls.length;

		for (const row of rows.slice(0, 5)) {
			act(() => setNavigationRowId(row.id));
			expect(models.at(-1)?.selectedRows).toBe(initial.selectedRows);
			expect(models.at(-1)?.visibleRows).toBe(initial.visibleRows);
			expect(getVisibleObjectRows()).toBe(initial.visibleRows);
		}
		act(() => setObjectPage((page) => ({ ...page, status: "Listing complete." })));
		expect(filterCalls).toHaveBeenCalledTimes(initialFilterCalls);

		act(() =>
			setRendererSnapshot(
				makeConnectionSnapshot(connection, { ...tab, selectedRowIds: tab.selectedRowIds!.slice(0, 9_000) }),
			),
		);
		expect(models.at(-1)?.selectedRows).toHaveLength(9_000);
		expect(models.at(-1)?.selectedRowIdSet.size).toBe(9_000);
		expect(models.at(-1)?.visibleRows).toBe(initial.visibleRows);
		expect(filterCalls).toHaveBeenCalledTimes(initialFilterCalls + 1);
		expect(sortCalls).toHaveBeenCalledTimes(1);
	});
});

function modelFor({
	connections = [browserConnection()],
	page,
	tab = browserTab(),
}: {
	connections?: ConnectionMetadata[];
	page: ObjectPageState;
	tab?: BrowseTabState;
}): BrowserViewModel {
	const snapshot = makeConnectionSnapshot(browserConnection(), tab);
	setRendererSnapshot({ ...snapshot, config: { ...snapshot.config, connections } });
	setObjectPage(page);
	return renderHook(() => useBrowserViewModel()).result.current;
}

function BrowserViewModelMemoProbe({ onModel }: { onModel: (model: BrowserViewModel) => void }): React.JSX.Element {
	const [, setRenderCount] = useState(0);

	return (
		<>
			<button onClick={() => setRenderCount((count) => count + 1)}>Rerender probe</button>
			<BrowserViewModelCapture onModel={onModel} />
		</>
	);
}

function BrowserViewModelCapture({ onModel }: { onModel: (model: BrowserViewModel) => void }): null {
	const model = useBrowserViewModel();
	useEffect(() => {
		// Capture every committed render, including ones where the memoized model is unchanged.
		onModel(model);
	});
	return null;
}

function BrowserViewModelProbe(): React.JSX.Element {
	const model = useBrowserViewModel();
	return (
		<output data-testid="browser-view-model">
			{JSON.stringify({
				activeConnectionId: model.activeConnection?.id ?? null,
				activeRowElementId: model.activeRowElementId ?? null,
				browserStatusLocation: model.browserStatusLocation ?? null,
				navigationRowId: model.navigationRowId ?? null,
				selectedRowIds: [...model.selectedRowIdSet],
				selectedRows: model.selectedRows.map((row) => row.id),
				tableSort: model.tableSort ?? null,
				visibleRows: model.visibleRows.map((row) => row.id),
			})}
		</output>
	);
}

function readProbe(): unknown {
	return JSON.parse(screen.getByTestId("browser-view-model").textContent ?? "{}");
}
