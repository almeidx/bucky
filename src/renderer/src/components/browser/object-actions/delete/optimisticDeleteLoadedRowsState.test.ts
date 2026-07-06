import { describe, expect, it } from "vitest";
import {
  optimisticDeleteLoadedRowsStatus,
  optimisticDeleteObjectPage,
} from "./optimisticDeleteState.js";
import {
  deletedPrefixChildRow,
  deletedPrefixRow,
  deletedRow,
  keptRow,
  objectPage,
} from "./optimisticDeleteStateTestHelpers.js";

describe("optimistic delete loaded-row state", () => {
  it("removes deleted object rows and prefix-contained rows from loaded pages", () => {
    expect(
      optimisticDeleteObjectPage(
        objectPage([deletedRow, keptRow, deletedPrefixRow, deletedPrefixChildRow]),
        new Set([deletedRow.key]),
        ["logs/"],
      ),
    ).toEqual({
      ...objectPage([deletedRow, keptRow, deletedPrefixRow, deletedPrefixChildRow]),
      rows: [keptRow],
      status: optimisticDeleteLoadedRowsStatus(3),
    });
  });

  it("returns the existing page when no loaded rows are removed", () => {
    const page = objectPage([keptRow]);

    expect(optimisticDeleteObjectPage(page, new Set([deletedRow.key]), ["logs/"])).toBe(page);
  });
});
