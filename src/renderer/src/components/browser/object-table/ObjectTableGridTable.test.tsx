/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { createRef, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableGrid } from "./ObjectTableGrid.js";
import { ObjectTableGridTable } from "./ObjectTableGridTable.js";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";
import { objectRowElementId, objectTableCellElementId } from "./objectTableRowPresentationModel.js";
import type { ObjectTableVirtualizerModel } from "./useObjectTableVirtualizer.js";
import { useObjectTableModel } from "./ObjectTable.js";

describe("ObjectTableGridTable", () => {
  it("builds stable TanStack Table rows for object rendering", () => {
    let model: ReturnType<typeof useObjectTableModel> | undefined;

    render(
      <ObjectTableGridTableProbe
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model?.tableRows.map((row) => row.original.displayName)).toEqual(["app.log"]);
    expect(model?.tableRows.map((row) => row.id)).toEqual(["object:logs/app.log"]);
    expect(
      model?.headerGroups.flatMap((headerGroup) => headerGroup.headers.map((header) => header.id)),
    ).toEqual(["name", "type", "size", "lastModified"]);
    expect(model?.leafColumns.map((column) => column.id)).toEqual([
      "name",
      "type",
      "size",
      "lastModified",
    ]);
    expect(model?.tableRows[0]?.getAllCells().map((cell) => cell.column.id)).toEqual([
      "name",
      "type",
      "size",
      "lastModified",
    ]);
  });

  it("renders semantic TanStack headers and virtualized body rows without nested controls", () => {
    const { container } = render(<ObjectTableGridTableProbe />);

    expect(container.querySelectorAll("col")).toHaveLength(4);
    expect(Array.from(container.querySelectorAll("col")).map((col) => col.className)).toEqual([
      "object-table-name-column",
      "object-table-type-column",
      "object-table-size-column",
      "object-table-modified-column",
    ]);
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
    expect(
      screen.queryByRole("button", { name: "Sort by Name, ascending" }),
    ).not.toBeInTheDocument();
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
    expect(
      within(container).getByRole("button", { name: "Sort by Name, ascending" }),
    ).toBeVisible();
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

  it("exposes no stale active descendant while virtualization mounts the navigation row", async () => {
    const rows = [
      objectRow({ displayName: "first.log", id: "object:first.log", key: "first.log" }),
      objectRow({ displayName: "last.log", id: "object:last.log", key: "last.log" }),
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

    expect(grid).not.toHaveAttribute("aria-activedescendant");
    expect(screen.getByRole("rowheader", { name: "first.log" })).not.toHaveAttribute(
      "data-active-cell",
    );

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

function ObjectTableGridTableProbe({
  onModel,
  status,
}: {
  onModel?(model: ReturnType<typeof useObjectTableModel>): void;
  status?: ObjectRow["status"];
}): ReactElement {
  const model = useObjectTableModel({ rows: [objectRow({ status })] });
  onModel?.(model);
  return (
    <ObjectTableGridTable
      activeCellElementId={objectTableCellElementId(objectRowElementId("object:logs/app.log"), 2)}
      activeRowElementId={objectRowElementId("object:logs/app.log")}
      columnCount={model.leafColumns.length}
      headerGroups={model.headerGroups}
      leafColumns={model.leafColumns}
      selectedRowIds={new Set(["object:logs/app.log"])}
      tableRows={model.tableRows}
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
      virtualizer={virtualizerModel({ index: virtualIndex, virtualized: true })}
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

function virtualizerModel({
  index = 0,
  virtualized = false,
}: { index?: number; virtualized?: boolean } = {}): ObjectTableVirtualizerModel {
  return {
    bottomPadding: 0,
    cancelPendingActiveRowReveal: vi.fn<() => void>(),
    measureElement: vi.fn<(element: HTMLTableRowElement | null) => void>(),
    requestActiveRowReveal: vi.fn<() => void>(),
    topPadding: 0,
    virtualized,
    virtualRowsToRender: [{ index }],
  };
}

function objectRow(patch: Partial<ObjectRow> = {}): ObjectRow {
  return {
    displayName: "app.log",
    id: "object:logs/app.log",
    key: "logs/app.log",
    type: "object",
    ...patch,
  };
}
