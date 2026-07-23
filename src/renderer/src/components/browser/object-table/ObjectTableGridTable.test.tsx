/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableGridTable } from "./ObjectTableGridTable.js";
import type { ObjectTableVirtualizerModel } from "./useObjectTableVirtualizer.js";
import { useObjectTableModel } from "./useObjectTableModel.js";

describe("ObjectTableGridTable", () => {
  it("renders TanStack columns, headers, and virtualized body rows together", () => {
    const { container } = render(<ObjectTableGridTableProbe />);

    expect(container.querySelectorAll("col")).toHaveLength(4);
    expect(screen.getByRole("columnheader", { name: "Name" })).toBeVisible();
    expect(screen.getByText("app.log")).toBeVisible();
    expect(container.querySelector("tbody tr")?.getAttribute("aria-selected")).toBe("true");
  });

  it("renders warning and error row statuses with semantic badges", () => {
    const { rerender } = render(<ObjectTableGridTableProbe status="warning" />);

    expect(screen.getByText("Warning").closest('[data-slot="badge"]')).toHaveAttribute(
      "data-status",
      "warning",
    );
    expect(screen.getByText("Warning").closest('[data-slot="badge"]')).toHaveAttribute(
      "data-variant",
      "outline",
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
      columnCount={leafColumns.length}
      headerGroups={headerGroups}
      leafColumns={leafColumns}
      selectedRowIds={new Set(["object:logs/app.log"])}
      tableRows={tableRows}
      virtualizer={virtualizerModel()}
      onOpenRow={() => {}}
      onRowContextMenu={() => {}}
      onRowSelect={() => {}}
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
