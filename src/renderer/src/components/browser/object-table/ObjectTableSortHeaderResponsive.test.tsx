/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { type ReactElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectTableResponsiveSortMenu } from "./ObjectTableResponsiveSortMenu.js";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";
import { buildObjectTableResponsiveSortModel } from "./objectTableResponsiveSortModel.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";
import { useObjectTableModel } from "./ObjectTable.js";

const nativeGetBoundingClientRect = Element.prototype.getBoundingClientRect;
const NativeResizeObserver = globalThis.ResizeObserver;

let objectTableWidth = 1_000;
let resizeObservers: TestResizeObserver[] = [];
const sizeAscendingTriggerName =
  "Sort objects. Currently sorted by Size, ascending. Open sort menu.";

beforeEach(() => {
  objectTableWidth = 1_000;
  resizeObservers = [];
  Object.defineProperty(Element.prototype, "getBoundingClientRect", {
    configurable: true,
    value(this: Element): DOMRect {
      if (this.classList.contains("object-table")) {
        return new DOMRect(0, 0, objectTableWidth, 600);
      }
      return nativeGetBoundingClientRect.call(this);
    },
  });
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: TestResizeObserver,
  });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(Element.prototype, "getBoundingClientRect", {
    configurable: true,
    value: nativeGetBoundingClientRect,
  });
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: NativeResizeObserver,
  });
});

describe("ObjectTableSortHeader responsive controls", () => {
  it("hands compact-trigger focus to the current wide sort button on growth", () => {
    objectTableWidth = 700;
    const { container } = render(<ObjectTableSortHeaderProbe />);
    const compactTrigger = screen.getByRole("button", {
      name: sizeAscendingTriggerName,
    });

    expect(compactTrigger).toBeInTheDocument();
    expect(container.querySelectorAll('[data-object-table-sort-control="wide"]')).toHaveLength(0);
    compactTrigger.focus();

    resizeObjectTable(1_000);

    expect(screen.queryByRole("button", { name: /Open sort menu/u })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sort by Size, descending" })).toHaveFocus();
    expect(container.querySelectorAll('[data-object-table-sort-control="wide"]')).toHaveLength(4);
    expect(container.querySelector("[data-object-table-sort-header]")).toBeInTheDocument();
    expect(container.querySelector("[data-object-table-sort-header]")?.parentElement).toHaveClass(
      "sticky",
      "top-0",
    );
    expect(
      screen.getByRole("button", {
        description: "Currently sorted ascending.",
        name: "Sort by Size, descending",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        description: "Not currently sorted.",
        name: "Sort by Name, ascending",
      }),
    ).toBeInTheDocument();
  });

  it("hands focused wide-header focus to the sole compact trigger on shrink", () => {
    const { container } = render(<ObjectTableSortHeaderProbe />);
    const modifiedSort = screen.getByRole("button", {
      name: "Sort by Last modified, ascending",
    });
    modifiedSort.focus();

    resizeObjectTable(700);

    expect(
      screen.getByRole("button", {
        name: sizeAscendingTriggerName,
      }),
    ).toHaveFocus();
    expect(container.querySelectorAll('[data-object-table-sort-control="wide"]')).toHaveLength(0);
    expect(container.querySelector("[data-object-table-sort-header]")).not.toBeInTheDocument();
  });

  it("restores the same wide sort control after a compact round trip", () => {
    render(<ObjectTableSortHeaderProbe />);
    screen.getByRole("button", { name: "Sort by Last modified, ascending" }).focus();

    resizeObjectTable(700);
    expect(
      screen.getByRole("button", {
        name: sizeAscendingTriggerName,
      }),
    ).toHaveFocus();

    resizeObjectTable(1_000);
    expect(screen.getByRole("button", { name: "Sort by Last modified, ascending" })).toHaveFocus();
  });

  it("restores the focused sort control when window-resize teardown temporarily drops focus", () => {
    render(<ObjectTableSortHeaderProbe />);
    const sizeSort = screen.getByRole("button", { name: "Sort by Size, descending" });
    sizeSort.focus();
    window.dispatchEvent(new Event("resize"));
    sizeSort.blur();
    expect(document.activeElement).toBe(document.body);

    resizeObjectTable(700);

    expect(
      screen.getByRole("button", {
        name: sizeAscendingTriggerName,
      }),
    ).toHaveFocus();
  });

  it("does not restore a sort control that was intentionally blurred before resize", () => {
    render(<ObjectTableSortHeaderProbe />);
    const sizeSort = screen.getByRole("button", { name: "Sort by Size, descending" });
    sizeSort.focus();
    sizeSort.blur();
    expect(document.activeElement).toBe(document.body);

    resizeObjectTable(700);

    expect(document.activeElement).toBe(document.body);
    expect(
      screen.getByRole("button", {
        name: sizeAscendingTriggerName,
      }),
    ).not.toHaveFocus();
  });

  it("closes and unmounts an open compact Base menu before rendering wide controls", async () => {
    objectTableWidth = 700;
    const user = userEvent.setup();
    render(<ObjectTableSortHeaderProbe />);
    const compactTrigger = screen.getByRole("button", {
      name: sizeAscendingTriggerName,
    });

    compactTrigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    expect(compactTrigger).toHaveAttribute("aria-expanded", "true");
    compactTrigger.focus();

    resizeObjectTable(1_000);

    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Open sort menu/u })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sort by Size, descending" })).toHaveFocus();
  });

  it("describes the current sort and every exact next action", () => {
    const model = buildObjectTableResponsiveSortModel({
      column: "size",
      direction: "asc",
    });

    expect(model.summary).toBe("Size");
    expect(model.menuLabel).toBe("Sort by");
    expect(model.triggerLabel).toBe(sizeAscendingTriggerName);
    expect(
      model.actions.map(({ ariaLabel, column, direction, directionLabel, label }) => ({
        ariaLabel,
        column,
        direction,
        directionLabel,
        label,
      })),
    ).toEqual([
      {
        ariaLabel: "Sort by Name, ascending",
        column: "name",
        direction: "asc",
        directionLabel: "Ascending",
        label: "Name",
      },
      {
        ariaLabel: "Sort by Type, ascending",
        column: "type",
        direction: "asc",
        directionLabel: "Ascending",
        label: "Type",
      },
      {
        ariaLabel: "Sort by Size, descending",
        column: "size",
        direction: "desc",
        directionLabel: "Descending",
        label: "Size",
      },
      {
        ariaLabel: "Sort by Last modified, ascending",
        column: "lastModified",
        direction: "asc",
        directionLabel: "Ascending",
        label: "Last modified",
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
      name: "Sort objects. Currently sorted by Last modified, descending. Open sort menu.",
    });
    expect(trigger).toHaveTextContent("Last modified");

    trigger.focus();
    await user.keyboard("{ArrowDown}");

    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Sort by Type, ascending" }));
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
        name: "Sort objects. Open sort menu.",
      }),
    ).toHaveTextContent("Sort");
  });
});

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
        sort={{ column: "size", direction: "asc" }}
        onSort={vi.fn<(column: ObjectTableSortColumn) => Promise<void>>(async () => undefined)}
      />
    </div>
  );
}

function resizeObjectTable(width: number): void {
  objectTableWidth = width;
  act(() => {
    for (const observer of resizeObservers) {
      observer.resizeObjectTable(width);
    }
  });
}

class TestResizeObserver implements ResizeObserver {
  readonly #callback: ResizeObserverCallback;
  readonly #targets = new Set<Element>();

  constructor(callback: ResizeObserverCallback) {
    this.#callback = callback;
    resizeObservers.push(this);
  }

  disconnect(): void {
    this.#targets.clear();
  }

  observe(target: Element): void {
    this.#targets.add(target);
  }

  unobserve(target: Element): void {
    this.#targets.delete(target);
  }

  resizeObjectTable(width: number): void {
    const objectTable = [...this.#targets].find((target) =>
      target.classList.contains("object-table"),
    );
    if (!objectTable) {
      return;
    }
    this.#callback([resizeObserverEntry(objectTable, width)], this);
  }
}

function resizeObserverEntry(target: Element, width: number): ResizeObserverEntry {
  return {
    borderBoxSize: [],
    contentBoxSize: [],
    contentRect: new DOMRect(0, 0, width, 600),
    devicePixelContentBoxSize: [],
    target,
  };
}
