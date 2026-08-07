/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import type { ReactElement, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  useObjectTableVirtualizer,
  type ObjectTableFocusedVirtualizerModel,
  type ObjectTableVirtualizerRow,
} from "./useObjectTableVirtualizer.js";

interface VirtualizerOptionsProbe {
  count: number;
  estimateSize(): number;
  getItemKey(index: number): string | number;
  getScrollElement(): HTMLDivElement | null;
  initialRect: { height: number; width: number };
  overscan: number;
  useFlushSync: boolean;
}

interface VirtualItemProbe {
  end: number;
  index: number;
  start: number;
}

interface VirtualizerProbe {
  getTotalSize(): number;
  getVirtualItems(): VirtualItemProbe[];
  measureElement(element: HTMLTableRowElement | null): void;
  scrollToIndex(index: number, options: { align: "auto" }): void;
}

const measureElementMock = vi.hoisted(() => vi.fn<(element: HTMLTableRowElement | null) => void>());
const scrollToIndexMock = vi.hoisted(() =>
  vi.fn<(index: number, options: { align: "auto" }) => void>(),
);
const virtualItemsMock = vi.hoisted(() => ({
  rows: [] as VirtualItemProbe[],
  totalSize: 0,
}));
const useVirtualizerMock = vi.hoisted(() =>
  vi.fn<(options: VirtualizerOptionsProbe) => VirtualizerProbe>(() => ({
    getTotalSize: () => virtualItemsMock.totalSize,
    getVirtualItems: () => virtualItemsMock.rows,
    measureElement: measureElementMock,
    scrollToIndex: scrollToIndexMock,
  })),
);

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: useVirtualizerMock,
}));

describe("useObjectTableVirtualizer", () => {
  afterEach(() => {
    measureElementMock.mockClear();
    scrollToIndexMock.mockClear();
    useVirtualizerMock.mockClear();
    virtualItemsMock.rows = [];
    virtualItemsMock.totalSize = 0;
  });

  it("configures TanStack Virtual for React 19-compatible object table scrolling", () => {
    const scrollElement = document.createElement("div");

    render(
      <ObjectTableVirtualizerProbe
        focusedTableRef={{ current: scrollElement }}
        tableRows={[tableRow("object:logs/app.log")]}
      />,
    );

    expect(useVirtualizerMock).toHaveBeenCalledOnce();
    const options = useVirtualizerMock.mock.calls[0]![0];
    expect(options).toMatchObject({
      count: 1,
      initialRect: { height: 600, width: 1000 },
      overscan: 16,
      useFlushSync: false,
    });
    expect(options.estimateSize()).toBe(34);
    expect(options.getItemKey(0)).toBe("object:logs/app.log");
    expect(options.getScrollElement()).toBe(scrollElement);
  });

  it("renders all rows without padding while jsdom has no measured virtual items", () => {
    let model: ObjectTableFocusedVirtualizerModel | undefined;

    render(
      <ObjectTableVirtualizerProbe
        focusedTableRef={{ current: document.createElement("div") }}
        tableRows={[tableRow("object:a.txt"), tableRow("object:b.txt")]}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model).toMatchObject({
      bottomPadding: 0,
      topPadding: 0,
      virtualized: false,
      virtualRowsToRender: [{ index: 0 }, { index: 1 }],
    });
  });

  it("passes measured virtual item padding through to the table body", () => {
    virtualItemsMock.rows = [{ index: 2, start: 68, end: 102 }];
    virtualItemsMock.totalSize = 170;
    let model: ObjectTableFocusedVirtualizerModel | undefined;

    render(
      <ObjectTableVirtualizerProbe
        focusedTableRef={{ current: document.createElement("div") }}
        tableRows={[tableRow("0"), tableRow("1"), tableRow("2"), tableRow("3"), tableRow("4")]}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model).toMatchObject({
      bottomPadding: 68,
      topPadding: 68,
      virtualized: true,
      virtualRowsToRender: [{ index: 2, start: 68, end: 102 }],
    });
  });

  it("forwards measured row elements to the TanStack Virtual instance", () => {
    const measuredRow = document.createElement("tr");
    let model: ObjectTableFocusedVirtualizerModel | undefined;

    render(
      <ObjectTableVirtualizerProbe
        focusedTableRef={{ current: document.createElement("div") }}
        tableRows={[tableRow("object:a.txt")]}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    model?.measureElement(measuredRow);

    expect(measureElementMock).toHaveBeenCalledWith(measuredRow);
  });

  it("scrolls logical keyboard focus into view and exposes it only while rendered", () => {
    virtualItemsMock.rows = [{ index: 2, start: 68, end: 102 }];
    virtualItemsMock.totalSize = 170;
    let model: ObjectTableFocusedVirtualizerModel | undefined;
    const rows = [tableRow("0"), tableRow("1"), tableRow("2"), tableRow("3"), tableRow("4")];
    const focusedTableRef = { current: document.createElement("div") };
    const { rerender } = render(
      <ObjectTableVirtualizerProbe
        activeRowIndex={4}
        focusedTableRef={focusedTableRef}
        tableRows={rows}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(scrollToIndexMock).toHaveBeenCalledWith(4, { align: "auto" });
    expect(model?.activeRowRendered).toBe(false);

    virtualItemsMock.rows = [{ index: 4, start: 136, end: 170 }];
    rerender(
      <ObjectTableVirtualizerProbe
        activeRowIndex={4}
        focusedTableRef={focusedTableRef}
        tableRows={rows}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model?.activeRowRendered).toBe(true);
  });

  it("does not scroll for missing or out-of-range logical focus", () => {
    const rows = [tableRow("0")];
    const focusedTableRef = { current: document.createElement("div") };
    const { rerender } = render(
      <ObjectTableVirtualizerProbe focusedTableRef={focusedTableRef} tableRows={rows} />,
    );

    expect(scrollToIndexMock).not.toHaveBeenCalled();

    rerender(
      <ObjectTableVirtualizerProbe
        activeRowIndex={-1}
        focusedTableRef={focusedTableRef}
        tableRows={rows}
      />,
    );
    expect(scrollToIndexMock).not.toHaveBeenCalled();
  });
});

function ObjectTableVirtualizerProbe({
  activeRowIndex,
  focusedTableRef,
  onModel,
  tableRows,
}: {
  activeRowIndex?: number;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  onModel?(model: ObjectTableFocusedVirtualizerModel): void;
  tableRows: ObjectTableVirtualizerRow[];
}): ReactElement | null {
  const model = useObjectTableVirtualizer({ activeRowIndex, focusedTableRef, tableRows });
  onModel?.(model);
  return null;
}

function tableRow(id: string): ObjectTableVirtualizerRow {
  return { id };
}
