/* @vitest-environment jsdom */
import { render } from "@testing-library/react";
import type { ReactElement, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  useObjectTableVirtualizer,
  type ObjectTableVirtualizerModel,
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
}

const measureElementMock = vi.hoisted(() => vi.fn<(element: HTMLTableRowElement | null) => void>());
const virtualItemsMock = vi.hoisted(() => ({
  rows: [] as VirtualItemProbe[],
  totalSize: 0,
}));
const useVirtualizerMock = vi.hoisted(() =>
  vi.fn<(options: VirtualizerOptionsProbe) => VirtualizerProbe>(() => ({
    getTotalSize: () => virtualItemsMock.totalSize,
    getVirtualItems: () => virtualItemsMock.rows,
    measureElement: measureElementMock,
  })),
);

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: useVirtualizerMock,
}));

describe("useObjectTableVirtualizer", () => {
  afterEach(() => {
    measureElementMock.mockClear();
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
    let model: ObjectTableVirtualizerModel | undefined;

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
    let model: ObjectTableVirtualizerModel | undefined;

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
    let model: ObjectTableVirtualizerModel | undefined;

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
});

function ObjectTableVirtualizerProbe({
  focusedTableRef,
  onModel,
  tableRows,
}: {
  focusedTableRef: RefObject<HTMLDivElement | null>;
  onModel?(model: ObjectTableVirtualizerModel): void;
  tableRows: ObjectTableVirtualizerRow[];
}): ReactElement | null {
  const model = useObjectTableVirtualizer({ focusedTableRef, tableRows });
  onModel?.(model);
  return null;
}

function tableRow(id: string): ObjectTableVirtualizerRow {
  return { id };
}
