/* @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { clearFilterDraft, setFilterDraft } from "../../../state/filterDraftStore.js";
import { resetObjectListFocus, setFocusedRowId } from "../../../state/objectListFocusStore.js";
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
import { useBrowserViewModel, type BrowserViewModel } from "./useBrowserViewModel.js";

describe("useBrowserViewModel", () => {
  afterEach(() => {
    cleanup();
    clearFilterDraft();
    resetObjectListFocus();
    resetObjectPage();
    resetRendererSnapshot();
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
    setFocusedRowId(focusedRowId);

    render(<BrowserViewModelProbe />);

    expect(readProbe()).toEqual({
      activeConnectionId: connection.id,
      activeRowElementId: objectRowElementId(focusedRowId),
      browserStatusLocation: "AWS · eu-west-1",
      focusedVisibleRowId: focusedRowId,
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
        focusedVisibleRowId: model.focusedVisibleRowId ?? null,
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
