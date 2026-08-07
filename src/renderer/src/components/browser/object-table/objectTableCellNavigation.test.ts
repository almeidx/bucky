/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import {
  nextObjectTableColumnIndex,
  objectTableVisibleColumnIndices,
} from "./objectTableCellNavigation.js";

describe("object table cell navigation", () => {
  it("skips responsive columns hidden from the rendered grid", () => {
    const table = document.createElement("table");
    document.body.appendChild(table);
    const body = table.createTBody();
    const row = body.insertRow();
    for (const [index, visible] of [
      [1, true],
      [2, false],
      [3, false],
      [4, true],
    ] as const) {
      const cell = row.insertCell();
      cell.setAttribute("aria-colindex", String(index));
      cell.style.display = visible ? "table-cell" : "none";
    }

    const visibleColumnIndices = objectTableVisibleColumnIndices(table);
    expect(visibleColumnIndices).toEqual([1, 4]);
    expect(nextObjectTableColumnIndex(1, "ArrowRight", visibleColumnIndices)).toBe(4);
    expect(nextObjectTableColumnIndex(4, "ArrowRight", visibleColumnIndices)).toBe(4);
    expect(nextObjectTableColumnIndex(4, "ArrowLeft", visibleColumnIndices)).toBe(1);
    expect(nextObjectTableColumnIndex(1, "ArrowLeft", visibleColumnIndices)).toBe(1);
  });
});
