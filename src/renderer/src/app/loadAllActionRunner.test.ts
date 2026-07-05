import { describe, expect, it } from "vitest";
import {
  activeTab,
  createHarness,
  objectPage,
  objectRow,
  source,
} from "./loadAllActionRunnerTestHelpers.js";

describe("loadAllActionRunner request actions", () => {
  it("opens load-all dialogs for active truncated pages", () => {
    const sort = { column: "size" as const, direction: "desc" as const };
    const harness = createHarness({
      activeTab: activeTab({ filterText: "error" }),
      page: objectPage({ isTruncated: true, rows: [objectRow("logs/a.txt")] }),
    });

    harness.actions.requestLoadAll("sort", sort);

    expect(harness.dialog).toEqual({
      kind: "load-all",
      source,
      reason: "sort",
      estimate: {
        estimatedObjects: 1001,
        estimatedListRequests: 2,
        estimatedMemoryBytes: 320320,
        message: "About 1,001 objects, 2 LIST requests, and 312.8 KiB RAM may be needed.",
      },
      filterText: "error",
      loadedCount: 1,
      sort,
    });
  });

  it("does not open load-all dialogs without an active truncated target", () => {
    const missingTarget = createHarness({ activeTab: undefined });
    missingTarget.actions.requestLoadAll();

    expect(missingTarget.dialog).toEqual({ kind: "none" });

    const completePage = createHarness({
      page: objectPage({ isTruncated: false, rows: [objectRow("logs/a.txt")] }),
    });
    completePage.actions.requestLoadAll();

    expect(completePage.dialog).toEqual({ kind: "none" });
  });
});
