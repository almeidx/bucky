/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createRef, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableGrid } from "./ObjectTableGrid.js";
import { objectRowElementId, objectTableCellElementId } from "./objectTableRowPresentationModel.js";
import { useObjectTableModel } from "./useObjectTableModel.js";
import type { ObjectTableVirtualizerModel } from "./useObjectTableVirtualizer.js";

describe("ObjectTableGrid", () => {
  it("keeps the active descendant on a rendered cell while virtualization catches up", async () => {
    const rows = [
      objectRow("object:first.log", "first.log"),
      objectRow("object:last.log", "last.log"),
    ];
    const { rerender } = render(
      <ObjectTableGridProbe
        activeRowElementId={objectRowElementId(rows[1]!.id)}
        activeRowRendered={false}
        rows={rows}
        virtualIndex={0}
      />,
    );
    const grid = screen.getByRole("grid", { name: "Object list" });
    grid.focus();

    const firstCellId = objectTableCellElementId(objectRowElementId(rows[0]!.id), 1);
    await waitFor(() => expect(grid).toHaveAttribute("aria-activedescendant", firstCellId));
    expect(screen.getByRole("rowheader", { name: "first.log" })).toHaveAttribute("id", firstCellId);

    rerender(
      <ObjectTableGridProbe
        activeRowElementId={objectRowElementId(rows[1]!.id)}
        activeRowRendered
        rows={rows}
        virtualIndex={1}
      />,
    );

    const lastCellId = objectTableCellElementId(objectRowElementId(rows[1]!.id), 1);
    await waitFor(() => expect(grid).toHaveAttribute("aria-activedescendant", lastCellId));
    expect(document.getElementById(lastCellId)).toHaveAttribute("data-active-cell", "true");
  });
});

function ObjectTableGridProbe({
  activeRowElementId,
  activeRowRendered,
  rows,
  virtualIndex,
}: {
  activeRowElementId?: string;
  activeRowRendered: boolean;
  rows: ObjectRow[];
  virtualIndex: number;
}): ReactElement {
  const { headerGroups, leafColumns, tableRows } = useObjectTableModel({ rows });
  return (
    <ObjectTableGrid
      activeRowElementId={activeRowElementId}
      activeRowRendered={activeRowRendered}
      focusedTableRef={createRef<HTMLDivElement>()}
      headerGroups={headerGroups}
      leafColumns={leafColumns}
      selectedRowIds={new Set()}
      tableRows={tableRows}
      virtualizer={virtualizerModel(virtualIndex)}
      onKeyDown={() => {}}
      onOpenRow={() => {}}
      onRowAuxClick={() => {}}
      onRowContextMenu={() => {}}
      onRowSelect={() => {}}
      onScroll={() => {}}
      onSort={() => Promise.resolve()}
      onWorkspaceContextMenu={() => {}}
    />
  );
}

function virtualizerModel(index: number): ObjectTableVirtualizerModel {
  return {
    bottomPadding: 0,
    measureElement: vi.fn<(element: HTMLTableRowElement | null) => void>(),
    topPadding: 0,
    virtualized: true,
    virtualRowsToRender: [{ index }],
  };
}

function objectRow(id: string, displayName: string): ObjectRow {
  return {
    displayName,
    id,
    key: displayName,
    type: "object",
  };
}
