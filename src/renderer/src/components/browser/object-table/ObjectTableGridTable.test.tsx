/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableGridTable } from "./ObjectTableGridTable.js";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";
import { objectRowElementId, objectTableCellElementId } from "./objectTableRowPresentationModel.js";
import type { ObjectTableVirtualizerModel } from "./useObjectTableVirtualizer.js";
import { useObjectTableModel } from "./useObjectTableModel.js";

describe("ObjectTableGridTable", () => {
  it("renders semantic TanStack headers and virtualized body rows without nested controls", () => {
    const { container } = render(<ObjectTableGridTableProbe />);

    expect(container.querySelectorAll("col")).toHaveLength(4);
    const grid = screen.getByRole("grid", { name: "Object list" });
    const rowElementId = objectRowElementId("object:logs/app.log");
    const activeCellElementId = objectTableCellElementId(rowElementId, 2);
    expect(grid).toBeInstanceOf(HTMLTableElement);
    expect(grid).toHaveAttribute("aria-activedescendant", activeCellElementId);
    expect(screen.getByRole("gridcell", { name: "Object" })).toHaveAttribute(
      "id",
      activeCellElementId,
    );
    expect(screen.getByRole("columnheader", { name: "Name" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Sort by name" })).not.toBeInTheDocument();
    expect(screen.getByText("app.log")).toBeVisible();
    expect(container.querySelector("thead")).toHaveAttribute("data-slot", "table-header");
    expect(container.querySelector("tbody")).toHaveAttribute("data-slot", "table-body");
    expect(container.querySelector("tbody tr")).toHaveAttribute("data-slot", "table-row");
    expect(container.querySelector("tbody tr")).toHaveAttribute("aria-selected", "true");
    expect(container.querySelector("tbody tr")).toHaveAttribute("data-state", "selected");
    expect(container.querySelector("tbody tr")).toHaveAttribute("data-active-row", "true");
    expect(
      Array.from(container.querySelectorAll("thead th")).map((header) => header.className),
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining("object-table-name-column"),
        expect.stringContaining("object-table-type-column"),
        expect.stringContaining("object-table-size-column"),
        expect.stringContaining("object-table-modified-column"),
      ]),
    );
    expect(
      Array.from(container.querySelectorAll("tbody :is(th, td)")).map((cell) => cell.className),
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining("object-table-name-column"),
        expect.stringContaining("object-table-type-column"),
        expect.stringContaining("object-table-size-column"),
        expect.stringContaining("object-table-modified-column"),
      ]),
    );
  });

  it("renders sortable controls in a separate presentational header table", () => {
    const { container } = render(<ObjectTableSortHeaderTableProbe />);

    expect(container.querySelector("table")).toHaveAttribute("role", "presentation");
    expect(container.querySelector("thead")).toHaveAttribute("role", "presentation");
    expect(within(container).getByRole("button", { name: "Sort by name" })).toBeVisible();
    expect(within(container).queryByRole("columnheader")).not.toBeInTheDocument();
  });

  it("renders warning and error row statuses with semantic badges", () => {
    const { rerender } = render(<ObjectTableGridTableProbe status="warning" />);

    expect(screen.getByText("Warning").closest('[data-slot="badge"]')).toHaveAttribute(
      "data-variant",
      "secondary",
    );
    expect(screen.getByText("Warning")).toHaveClass("min-w-0", "truncate");

    rerender(<ObjectTableGridTableProbe status="error" />);

    expect(screen.getByText("Error").closest('[data-slot="badge"]')).toHaveAttribute(
      "data-variant",
      "destructive",
    );
  });
});

function ObjectTableGridTableProbe({ status }: { status?: ObjectRow["status"] }): ReactElement {
  const { headerGroups, leafColumns, tableRows } = useObjectTableModel({
    rows: [objectRow(status)],
  });
  return (
    <ObjectTableGridTable
      activeCellElementId={objectTableCellElementId(objectRowElementId("object:logs/app.log"), 2)}
      activeRowElementId={objectRowElementId("object:logs/app.log")}
      columnCount={leafColumns.length}
      headerGroups={headerGroups}
      leafColumns={leafColumns}
      selectedRowIds={new Set(["object:logs/app.log"])}
      tableRows={tableRows}
      virtualizer={virtualizerModel()}
      onOpenRow={() => {}}
      onRowAuxClick={() => {}}
      onRowContextMenu={() => {}}
      onRowSelect={() => {}}
    />
  );
}

function ObjectTableSortHeaderTableProbe(): ReactElement {
  const { headerGroups, leafColumns } = useObjectTableModel({
    rows: [objectRow()],
  });
  return (
    <ObjectTableSortHeaderTable
      headerGroups={headerGroups}
      leafColumns={leafColumns}
      onSort={() => Promise.resolve()}
    />
  );
}

function virtualizerModel(): ObjectTableVirtualizerModel {
  return {
    bottomPadding: 0,
    measureElement: vi.fn<(element: HTMLTableRowElement | null) => void>(),
    topPadding: 0,
    virtualized: false,
    virtualRowsToRender: [{ index: 0 }],
  };
}

function objectRow(status?: ObjectRow["status"]): ObjectRow {
  return {
    displayName: "app.log",
    id: "object:logs/app.log",
    key: "logs/app.log",
    status,
    type: "object",
  };
}
