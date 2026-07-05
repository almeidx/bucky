import { describe, expect, it } from "vitest";
import { objectTableSortActionPlan } from "./objectTableViewStatePlan.js";

describe("objectTableViewStatePlan", () => {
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
