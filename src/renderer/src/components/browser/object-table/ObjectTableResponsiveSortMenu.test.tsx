/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { type ReactElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ObjectTableResponsiveSortMenu } from "./ObjectTableResponsiveSortMenu.js";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";
import { buildObjectTableResponsiveSortModel } from "./objectTableResponsiveSortModel.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import { useObjectTableModel } from "./useObjectTableModel.js";

afterEach(cleanup);

describe("ObjectTableResponsiveSortMenu", () => {
  it("describes the current sort and every exact next action", () => {
    const model = buildObjectTableResponsiveSortModel({
      column: "size",
      direction: "asc",
    });

    expect(model.summary).toBe("Sort: Size, ascending");
    expect(model.triggerLabel).toBe(
      "Sort objects. Current sort: Size, ascending. Open sort actions.",
    );
    expect(
      model.actions.map(({ column, direction, label }) => ({ column, direction, label })),
    ).toEqual([
      { column: "name", direction: "asc", label: "Sort Name ascending" },
      { column: "type", direction: "asc", label: "Sort Type ascending" },
      { column: "size", direction: "desc", label: "Reverse Size to descending" },
      {
        column: "lastModified",
        direction: "asc",
        label: "Sort Last modified ascending",
      },
    ]);
  });

  it("uses a stock dropdown menu to apply hidden-column sorts", async () => {
    const onSort = vi.fn<(column: ObjectTableSortColumn) => Promise<void>>(async () => undefined);
    const user = userEvent.setup();

    render(
      <ObjectTableResponsiveSortMenuProbe
        sort={{ column: "lastModified", direction: "desc" }}
        onSort={onSort}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Sort objects. Current sort: Last modified, descending. Open sort actions.",
    });
    expect(trigger).toHaveTextContent("Sort: Last modified, descending");

    trigger.focus();
    await user.keyboard("{ArrowDown}");

    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Sort Type ascending" }));
    expect(onSort).toHaveBeenCalledWith("type");
  });

  it("names the unsorted state instead of implying an active column", () => {
    render(
      <ObjectTableResponsiveSortMenuProbe
        onSort={vi.fn<(column: ObjectTableSortColumn) => Promise<void>>(async () => undefined)}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Sort objects. Current sort: Default order. Open sort actions.",
      }),
    ).toHaveTextContent("Sort: Default order");
  });

  it("describes current direction and next actions on wide header buttons", () => {
    const { container } = render(<ObjectTableSortHeaderProbe />);

    expect(container.querySelector("[data-object-table-sort-header]")?.parentElement).toHaveClass(
      "sticky",
      "top-0",
    );

    expect(
      screen.getByRole("button", {
        description: "Currently sorted by name, ascending. Activating reverses to descending.",
        name: "Sort by name",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        description: "Not currently sorted by size. Activating sorts ascending.",
        name: "Sort by size",
      }),
    ).toBeInTheDocument();
  });
});

function ObjectTableSortHeaderProbe(): ReactElement {
  const { headerGroups, leafColumns } = useObjectTableModel({
    rows: [
      {
        displayName: "manifest.json",
        id: "object:manifest.json",
        key: "manifest.json",
        type: "object",
      },
    ],
  });

  return (
    <div className="object-table">
      <ObjectTableSortHeaderTable
        headerGroups={headerGroups}
        leafColumns={leafColumns}
        sort={{ column: "name", direction: "asc" }}
        onSort={vi.fn<(column: ObjectTableSortColumn) => Promise<void>>(async () => undefined)}
      />
    </div>
  );
}

function ObjectTableResponsiveSortMenuProbe({
  sort,
  onSort,
}: {
  sort?: ObjectTableSortState;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <ObjectTableResponsiveSortMenu
      controlOwnerId="responsive-sort-test"
      open={open}
      sort={sort}
      onOpenChange={setOpen}
      onSort={onSort}
    />
  );
}
