/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";
import type { ObjectTableSortColumn } from "./objectTableTypes.js";
import { useObjectTableModel } from "./useObjectTableModel.js";

const nativeGetBoundingClientRect = Element.prototype.getBoundingClientRect;
const NativeResizeObserver = globalThis.ResizeObserver;

let objectTableWidth = 1_000;
let resizeObservers: TestResizeObserver[] = [];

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
      name: "Sort objects. Current sort: Size, ascending. Open sort actions.",
    });

    expect(compactTrigger).toBeInTheDocument();
    expect(container.querySelectorAll('[data-object-table-sort-control="wide"]')).toHaveLength(0);
    compactTrigger.focus();

    resizeObjectTable(1_000);

    expect(screen.queryByRole("button", { name: /Open sort actions/u })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sort by size" })).toHaveFocus();
    expect(container.querySelectorAll('[data-object-table-sort-control="wide"]')).toHaveLength(4);
    expect(container.querySelector("[data-object-table-sort-header]")).toBeInTheDocument();
  });

  it("hands focused wide-header focus to the sole compact trigger on shrink", () => {
    const { container } = render(<ObjectTableSortHeaderProbe />);
    const modifiedSort = screen.getByRole("button", { name: "Sort by last modified" });
    modifiedSort.focus();

    resizeObjectTable(700);

    expect(
      screen.getByRole("button", {
        name: "Sort objects. Current sort: Size, ascending. Open sort actions.",
      }),
    ).toHaveFocus();
    expect(container.querySelectorAll('[data-object-table-sort-control="wide"]')).toHaveLength(0);
    expect(container.querySelector("[data-object-table-sort-header]")).not.toBeInTheDocument();
  });

  it("restores the same wide sort control after a compact round trip", () => {
    render(<ObjectTableSortHeaderProbe />);
    screen.getByRole("button", { name: "Sort by last modified" }).focus();

    resizeObjectTable(700);
    expect(
      screen.getByRole("button", {
        name: "Sort objects. Current sort: Size, ascending. Open sort actions.",
      }),
    ).toHaveFocus();

    resizeObjectTable(1_000);
    expect(screen.getByRole("button", { name: "Sort by last modified" })).toHaveFocus();
  });

  it("restores the focused sort control when window-resize teardown temporarily drops focus", () => {
    render(<ObjectTableSortHeaderProbe />);
    const sizeSort = screen.getByRole("button", { name: "Sort by size" });
    sizeSort.focus();
    window.dispatchEvent(new Event("resize"));
    sizeSort.blur();
    expect(document.activeElement).toBe(document.body);

    resizeObjectTable(700);

    expect(
      screen.getByRole("button", {
        name: "Sort objects. Current sort: Size, ascending. Open sort actions.",
      }),
    ).toHaveFocus();
  });

  it("does not restore a sort control that was intentionally blurred before resize", () => {
    render(<ObjectTableSortHeaderProbe />);
    const sizeSort = screen.getByRole("button", { name: "Sort by size" });
    sizeSort.focus();
    sizeSort.blur();
    expect(document.activeElement).toBe(document.body);

    resizeObjectTable(700);

    expect(document.activeElement).toBe(document.body);
    expect(
      screen.getByRole("button", {
        name: "Sort objects. Current sort: Size, ascending. Open sort actions.",
      }),
    ).not.toHaveFocus();
  });

  it("closes and unmounts an open compact Base menu before rendering wide controls", async () => {
    objectTableWidth = 700;
    const user = userEvent.setup();
    render(<ObjectTableSortHeaderProbe />);
    const compactTrigger = screen.getByRole("button", {
      name: "Sort objects. Current sort: Size, ascending. Open sort actions.",
    });

    compactTrigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    expect(compactTrigger).toHaveAttribute("aria-expanded", "true");
    compactTrigger.focus();

    resizeObjectTable(1_000);

    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Open sort actions/u })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sort by size" })).toHaveFocus();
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
