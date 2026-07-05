import { describe, expect, it } from "vitest";
import { getObjectTableVirtualLayout } from "./objectTableVirtualLayout.js";

describe("objectTableVirtualLayout", () => {
  it("renders all table rows when jsdom has no virtual measurements", () => {
    expect(
      getObjectTableVirtualLayout({
        tableRowCount: 3,
        totalSize: 0,
        virtualRows: [],
      }),
    ).toEqual({
      bottomPadding: 0,
      topPadding: 0,
      virtualized: false,
      virtualRowsToRender: [{ index: 0 }, { index: 1 }, { index: 2 }],
    });
  });

  it("derives virtual padding from the first and last measured rows", () => {
    expect(
      getObjectTableVirtualLayout({
        tableRowCount: 10,
        totalSize: 340,
        virtualRows: [
          { end: 102, index: 2, start: 68 },
          { end: 136, index: 3, start: 102 },
        ],
      }),
    ).toEqual({
      bottomPadding: 204,
      topPadding: 68,
      virtualized: true,
      virtualRowsToRender: [
        { end: 102, index: 2, start: 68 },
        { end: 136, index: 3, start: 102 },
      ],
    });
  });

  it("clamps bottom padding when a measured row extends beyond total size", () => {
    expect(
      getObjectTableVirtualLayout({
        tableRowCount: 10,
        totalSize: 100,
        virtualRows: [{ end: 120, index: 2, start: 86 }],
      }),
    ).toMatchObject({
      bottomPadding: 0,
      topPadding: 86,
      virtualized: true,
    });
  });
});
