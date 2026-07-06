/* @vitest-environment jsdom */
import { render } from "@testing-library/react";
import type { ReactElement, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { useObjectTableRenderModel } from "./useObjectTableRenderModel.js";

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
}

const useVirtualizerMock = vi.hoisted(() =>
  vi.fn<(options: VirtualizerOptionsProbe) => VirtualizerProbe>((options) => ({
    getTotalSize: () => 0,
    getVirtualItems: () => [],
    measureElement: vi.fn<(element: HTMLTableRowElement | null) => void>(),
    options,
  })),
);

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: useVirtualizerMock,
}));

describe("useObjectTableRenderModel", () => {
  afterEach(() => {
    useVirtualizerMock.mockClear();
  });

  it("combines TanStack Table rows with TanStack Virtual layout state", () => {
    const scrollElement = document.createElement("div");
    let model: ReturnType<typeof useObjectTableRenderModel> | undefined;

    render(
      <ObjectTableRenderModelProbe
        focusedTableRef={{ current: scrollElement }}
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
  });
});

function ObjectTableRenderModelProbe({
  focusedTableRef,
  onModel,
  rows,
}: {
  focusedTableRef: RefObject<HTMLDivElement | null>;
  onModel(model: ReturnType<typeof useObjectTableRenderModel>): void;
  rows: ObjectRow[];
}): ReactElement | null {
  onModel(useObjectTableRenderModel({ focusedTableRef, rows }));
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
