/* @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TabId } from "../../../../../shared/types.js";
import { clearFilterDraft, setFilterDraft } from "../../../state/filterDraftStore.js";
import { resetObjectListFocus, setNavigationRowId } from "../../../state/objectListFocusStore.js";
import { resetObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import {
  resetRendererSnapshot,
  setRendererSnapshot,
} from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot } from "../../app/appRenderPropsStateTestFixtures.js";
import { objectRowElementId } from "../object-table/ObjectTableRow.js";
import {
  browserConnection,
  browserObjectPage,
  browserTab,
  browserViewObjectRows,
} from "./browserViewModelStateTestHelpers.js";
import {
  getVisibleObjectRows,
  useBrowserViewModel,
  type BrowserViewModel,
} from "./useBrowserViewModel.js";

describe("useBrowserViewModel", () => {
  afterEach(() => {
    cleanup();
    clearFilterDraft();
    resetObjectListFocus();
    resetObjectPage();
    resetRendererSnapshot();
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
    setRendererSnapshot(makeSnapshot(connection, tab));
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

  it("memoizes the model until a source input changes", () => {
    const connection = browserConnection();
    const tab = browserTab();
    const models: BrowserViewModel[] = [];
    setRendererSnapshot(makeSnapshot(connection, tab));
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
    setRendererSnapshot(makeSnapshot(connection, tab));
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
        makeSnapshot(connection, {
          ...tab,
          selectedRowIds: ["object:alpha.txt"],
          sort: { ...tab.sort!, complete: false },
        }),
      ),
    );
    const selected = models.at(-1)!;
    expect(selected.selectedRows.map((row) => row.id)).toEqual(["object:alpha.txt"]);
    expect(selected.visibleRows).toBe(initial.visibleRows);

    act(() =>
      setObjectPage((page) => ({ ...page, loading: true, status: "Loading more objects." })),
    );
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
    setRendererSnapshot(makeSnapshot(connection, tab));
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
      setRendererSnapshot(makeSnapshot(connection, nextTab));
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
      setRendererSnapshot(makeSnapshot(connection, tab));
      clearFilterDraft();
      expect(getVisibleObjectRows().map((row) => row.id)).toEqual(["object:alpha.txt"]);
    });
    expect(getVisibleObjectRows()).toBe(models.at(-1)?.visibleRows);

    act(() => resetRendererSnapshot());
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
    setRendererSnapshot(makeSnapshot(connection, tab));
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
        makeSnapshot(connection, { ...tab, selectedRowIds: tab.selectedRowIds!.slice(0, 9_000) }),
      ),
    );
    expect(models.at(-1)?.selectedRows).toHaveLength(9_000);
    expect(models.at(-1)?.selectedRowIdSet.size).toBe(9_000);
    expect(models.at(-1)?.visibleRows).toBe(initial.visibleRows);
    expect(filterCalls).toHaveBeenCalledTimes(initialFilterCalls + 1);
    expect(sortCalls).toHaveBeenCalledTimes(1);
  });
});

function BrowserViewModelMemoProbe({
  onModel,
}: {
  onModel(model: BrowserViewModel): void;
}): React.JSX.Element {
  const [, setRenderCount] = useState(0);

  return (
    <>
      <button onClick={() => setRenderCount((count) => count + 1)}>Rerender probe</button>
      <BrowserViewModelCapture onModel={onModel} />
    </>
  );
}

function BrowserViewModelCapture({ onModel }: { onModel(model: BrowserViewModel): void }): null {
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
