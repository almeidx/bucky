/* @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { resetObjectListFocus, setFocusedRowId } from "../../../state/objectListFocusStore.js";
import { resetObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import {
  resetRendererSnapshot,
  setRendererSnapshot,
} from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot } from "../../app/appRenderPropsTestHelpers.js";
import { objectRowElementId } from "../object-table/ObjectTableRow.js";
import {
  browserConnection,
  browserObjectPage,
  browserTab,
  browserViewObjectRows,
} from "./browserViewModelStateTestHelpers.js";
import { useBrowserViewModel } from "./useBrowserViewModel.js";

describe("useBrowserViewModel", () => {
  afterEach(() => {
    cleanup();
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
      selectedRowIds: [focusedRowId],
      selectedRows: [focusedRowId],
      tableSort: { column: "name", direction: "asc" },
      visibleRows: ["object:alpha.txt", "object:beta.txt"],
    });
  });
});

function BrowserViewModelProbe(): React.JSX.Element {
  const model = useBrowserViewModel();
  return (
    <output data-testid="browser-view-model">
      {JSON.stringify({
        activeConnectionId: model.activeConnection?.id ?? null,
        activeRowElementId: model.activeRowElementId ?? null,
        browserStatusLocation: model.browserStatusLocation ?? null,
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
