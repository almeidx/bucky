import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  getNextObjectTableSort,
  objectTableSortStateForView,
  visibleObjectTableRowCount,
  visibleObjectTableRows,
} from "./objectTableViewModel.js";
import { objectTableSortActionPlan } from "./objectTableViewStateActions.js";

const rows: ObjectRow[] = [
  row("object:beta.txt", "beta.txt", {
    contentType: "text/plain",
    size: 200,
    storageClass: "STANDARD",
  }),
  row("object:gamma.json", "gamma.json", {
    contentType: "application/json",
    size: 300,
    storageClass: "DEEP_ARCHIVE",
  }),
  row("object:alpha.txt", "alpha.txt", {
    contentType: "text/plain",
    size: 100,
    storageClass: "GLACIER",
  }),
];

describe("objectTableViewModel", () => {
  it("filters and sorts rows for supported object table columns", () => {
    const result = visibleObjectTableRows(rows, {
      filterText: "text",
      sort: { column: "name", direction: "asc" },
    });

    expect(result.map((item) => item.displayName)).toEqual(["alpha.txt", "beta.txt"]);
  });

  it("retains only the latest filtered view per listing", () => {
    const source = [...rows];
    const textState = {
      filterText: "text",
      sort: { column: "name" as const, direction: "asc" as const },
    };
    const first = visibleObjectTableRows(source, textState);
    const otherListing = visibleObjectTableRows([...source], textState);
    expect(otherListing).not.toBe(first);
    expect(visibleObjectTableRows(source, { ...textState, sort: { ...textState.sort } })).toBe(
      first,
    );

    visibleObjectTableRows(source, { ...textState, filterText: "json" });
    const restored = visibleObjectTableRows(source, textState);
    expect(restored).toEqual(first);
    expect(restored).not.toBe(first);
    expect(visibleObjectTableRows(source, textState)).toBe(restored);
  });

  it("counts filtered rows without paying for the sort the table applies", () => {
    const state = {
      filterText: "text",
      sort: { column: "name" as const, direction: "asc" as const },
    };

    expect(visibleObjectTableRowCount(rows, state)).toBe(
      visibleObjectTableRows(rows, state).length,
    );
    expect(visibleObjectTableRowCount(rows, { filterText: "text" })).toBe(2);
    expect(visibleObjectTableRowCount(rows)).toBe(rows.length);
  });

  it("ignores persisted sorts for columns that are not in the rendered table", () => {
    const result = visibleObjectTableRows(rows, {
      sort: { column: "storageClass", direction: "asc" },
    });

    expect(result).toEqual(rows);
  });

  it("narrows persisted sort state to rendered object table columns", () => {
    expect(
      objectTableSortStateForView({
        sort: { column: "lastModified", direction: "desc" },
      }),
    ).toEqual({ column: "lastModified", direction: "desc" });
    expect(
      objectTableSortStateForView({
        sort: { column: "storageClass", direction: "asc" },
      }),
    ).toBeUndefined();
  });

  it("builds the next sort patch from narrow table sort state", () => {
    expect(getNextObjectTableSort(undefined, "size")).toEqual({
      column: "size",
      direction: "asc",
    });
    expect(getNextObjectTableSort({ column: "size", direction: "asc" }, "size")).toEqual({
      column: "size",
      direction: "desc",
    });
    expect(getNextObjectTableSort({ column: "name", direction: "desc" }, "size")).toEqual({
      column: "size",
      direction: "asc",
    });
  });
});

describe("objectTableSortActionPlan", () => {
  it("updates view state immediately for complete pages and toggles sort direction", () => {
    expect(
      objectTableSortActionPlan({
        column: "size",
        loadAllSortAvailable: true,
        pageFullyLoaded: true,
        pageIsTruncated: false,
        tableSort: { column: "size", direction: "asc" },
      }),
    ).toEqual({
      kind: "update-view-state",
      sort: { column: "size", direction: "desc", complete: true },
    });
  });

  it("persists incomplete sort state for loaded but not fully complete pages", () => {
    expect(
      objectTableSortActionPlan({
        column: "lastModified",
        loadAllSortAvailable: true,
        pageFullyLoaded: false,
        pageIsTruncated: false,
      }),
    ).toEqual({
      kind: "update-view-state",
      sort: { column: "lastModified", direction: "asc", complete: false },
    });
  });

  it("requests load-all sorting for partial truncated pages when available", () => {
    expect(
      objectTableSortActionPlan({
        column: "name",
        loadAllSortAvailable: true,
        pageFullyLoaded: false,
        pageIsTruncated: true,
        tableSort: { column: "type", direction: "desc" },
      }),
    ).toEqual({
      kind: "request-load-all",
      sort: { column: "name", direction: "asc" },
    });
    expect(
      objectTableSortActionPlan({
        column: "name",
        loadAllSortAvailable: true,
        pageFullyLoaded: false,
        pageIsTruncated: true,
        tableSort: { column: "name", direction: "asc" },
      }),
    ).toEqual({
      kind: "request-load-all",
      sort: { column: "name", direction: "desc" },
    });
  });

  it("does nothing for partial truncated pages when load-all sorting is unavailable", () => {
    expect(
      objectTableSortActionPlan({
        column: "name",
        loadAllSortAvailable: false,
        pageFullyLoaded: false,
        pageIsTruncated: true,
      }),
    ).toEqual({ kind: "noop" });
  });
});

function row(id: string, displayName: string, state: Partial<ObjectRow> = {}): ObjectRow {
  return {
    id,
    type: "object",
    key: displayName,
    displayName,
    ...state,
  };
}
