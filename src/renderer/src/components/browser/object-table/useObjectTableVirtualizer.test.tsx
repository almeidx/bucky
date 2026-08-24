/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import type { ReactElement, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  useObjectTableVirtualizer,
  type ObjectTableFocusedVirtualizerModel,
  type ObjectTableVirtualizerRow,
} from "./useObjectTableVirtualizer.js";

interface VirtualItemProbe {
  end: number;
  index: number;
  start: number;
}

const scrollToIndexMock = vi.hoisted(() =>
  vi.fn<(index: number, options: { align: "auto" }) => void>(),
);
const virtualItemsMock = vi.hoisted(() => ({
  rows: [] as VirtualItemProbe[],
  totalSize: 0,
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: () => ({
    getTotalSize: () => virtualItemsMock.totalSize,
    getVirtualItems: () => virtualItemsMock.rows,
    measureElement: () => {},
    scrollToIndex: scrollToIndexMock,
  }),
}));

describe("useObjectTableVirtualizer", () => {
  afterEach(() => {
    scrollToIndexMock.mockClear();
    virtualItemsMock.rows = [];
    virtualItemsMock.totalSize = 0;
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

  it("does not scroll back to unchanged logical focus when rows append", () => {
    const focusedTableRef = { current: document.createElement("div") };
    const rows = [tableRow("0"), tableRow("1")];
    const { rerender } = render(
      <ObjectTableVirtualizerProbe
        activeRowIndex={0}
        focusedTableRef={focusedTableRef}
        tableRows={rows}
      />,
    );

    expect(scrollToIndexMock).toHaveBeenCalledOnce();

    rerender(
      <ObjectTableVirtualizerProbe
        activeRowIndex={0}
        focusedTableRef={focusedTableRef}
        tableRows={[...rows, tableRow("2"), tableRow("3")]}
      />,
    );

    expect(scrollToIndexMock).toHaveBeenCalledOnce();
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
