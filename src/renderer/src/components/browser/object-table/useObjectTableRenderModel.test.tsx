/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import type { ReactElement, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { useObjectTableRenderModel } from "./ObjectTable.js";

interface VirtualizerOptionsProbe {
  count: number;
  getItemKey(index: number): string | number;
  getScrollElement(): HTMLDivElement | null;
}

interface VirtualizerProbe {
  getTotalSize(): number;
  getVirtualItems(): [];
  measureElement(element: HTMLTableRowElement | null): void;
  options: VirtualizerOptionsProbe;
  scrollToIndex(index: number, options: { align: "auto" }): void;
}

const scrollToIndexMock = vi.hoisted(() =>
  vi.fn<(index: number, options: { align: "auto" }) => void>(),
);
const useVirtualizerMock = vi.hoisted(() =>
  vi.fn<(options: VirtualizerOptionsProbe) => VirtualizerProbe>((options) => ({
    getTotalSize: () => 0,
    getVirtualItems: () => [],
    measureElement: vi.fn<(element: HTMLTableRowElement | null) => void>(),
    options,
    scrollToIndex: scrollToIndexMock,
  })),
);

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: useVirtualizerMock,
}));

describe("useObjectTableRenderModel", () => {
  afterEach(() => {
    scrollToIndexMock.mockClear();
    useVirtualizerMock.mockClear();
  });

  it("combines TanStack Table rows with TanStack Virtual layout state", () => {
    const scrollElement = document.createElement("div");
    let model: ReturnType<typeof useObjectTableRenderModel> | undefined;

    render(
      <ObjectTableRenderModelProbe
        focusedTableRef={{ current: scrollElement }}
        navigationRowId="prefix:logs/"
        rows={[objectRow("object:logs/app.log", "app.log"), objectRow("prefix:logs/", "logs/")]}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model?.tableRows.map((row) => row.id)).toEqual(["object:logs/app.log", "prefix:logs/"]);
    expect(model?.leafColumns.map((column) => column.id)).toEqual([
      "name",
      "type",
      "size",
      "lastModified",
    ]);
    expect(model?.virtualizer).toMatchObject({
      activeRowRendered: true,
      bottomPadding: 0,
      topPadding: 0,
      virtualized: false,
      virtualRowsToRender: [{ index: 0 }, { index: 1 }],
    });

    expect(useVirtualizerMock).toHaveBeenCalledOnce();
    const options = useVirtualizerMock.mock.calls[0]![0];
    expect(options.count).toBe(2);
    expect(options.getItemKey(0)).toBe("object:logs/app.log");
    expect(options.getScrollElement()).toBe(scrollElement);
    expect(scrollToIndexMock).toHaveBeenCalledWith(1, { align: "auto" });
  });

  it("does not scroll without a focused row", () => {
    let model: ReturnType<typeof useObjectTableRenderModel> | undefined;

    render(
      <ObjectTableRenderModelProbe
        focusedTableRef={{ current: document.createElement("div") }}
        rows={[objectRow("object:logs/app.log", "app.log")]}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model?.virtualizer.activeRowRendered).toBe(false);
    expect(scrollToIndexMock).not.toHaveBeenCalled();
  });

  it("does not scroll when the focused row is missing", () => {
    let model: ReturnType<typeof useObjectTableRenderModel> | undefined;

    render(
      <ObjectTableRenderModelProbe
        focusedTableRef={{ current: document.createElement("div") }}
        navigationRowId="object:logs/missing.log"
        rows={[objectRow("object:logs/app.log", "app.log")]}
        onModel={(nextModel) => {
          model = nextModel;
        }}
      />,
    );

    expect(model?.virtualizer.activeRowRendered).toBe(false);
    expect(scrollToIndexMock).not.toHaveBeenCalled();
  });
});

function ObjectTableRenderModelProbe({
  focusedTableRef,
  navigationRowId,
  onModel,
  rows,
}: {
  focusedTableRef: RefObject<HTMLDivElement | null>;
  navigationRowId?: string;
  onModel(model: ReturnType<typeof useObjectTableRenderModel>): void;
  rows: ObjectRow[];
}): ReactElement | null {
  onModel(useObjectTableRenderModel({ focusedTableRef, navigationRowId, rows }));
  return null;
}

function objectRow(id: string, displayName: string): ObjectRow {
  return {
    id,
    type: id.startsWith("prefix:") ? "prefix" : "object",
    key: displayName,
    displayName,
  };
}
