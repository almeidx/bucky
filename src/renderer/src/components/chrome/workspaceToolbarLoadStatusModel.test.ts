import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { buildWorkspaceToolbarLoadStatusModel } from "./workspaceToolbarLoadStatusModel.js";

describe("workspaceToolbarLoadStatusModel", () => {
  it("builds manual load-all affordances for partial unfiltered pages", () => {
    const model = buildWorkspaceToolbarLoadStatusModel({
      filterText: "",
      page: objectPage({ fullyLoaded: false, isTruncated: true, rows: rows(3) }),
      visibleRowCount: 3,
    });

    expect(model.filterScopeText).toBe("Showing 3 loaded rows; more may exist.");
    expect(model.loadAllAction).toEqual({
      ariaLabel: "Load all rows",
      label: "Load all",
      reason: "manual",
      title: "About 1,003 objects, 2 LIST requests, and 313.4 KiB RAM may be needed.",
    });
    expect(model.loadedCountText).toBe("3 / 3");
    expect(model.loading).toBe(false);
  });

  it("builds filter load-all affordances for partial filtered pages", () => {
    const model = buildWorkspaceToolbarLoadStatusModel({
      filterText: "readme",
      page: objectPage({ fullyLoaded: false, isTruncated: true, rows: rows(1_200) }),
      visibleRowCount: 2,
    });

    expect(model.filterScopeText).toBe("Filtering 1,200 loaded rows; more may exist.");
    expect(model.loadAllAction?.ariaLabel).toBe("Load all and filter");
    expect(model.loadAllAction?.label).toBe("Load all and filter");
    expect(model.loadAllAction?.reason).toBe("filter");
    expect(model.loadedCountText).toBe("2 / 1,200");
  });

  it("shows all-row filter scope without load-all actions for complete filtered pages", () => {
    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "readme",
        page: objectPage({ fullyLoaded: true, rows: rows(4) }),
        visibleRowCount: 1,
      }),
    ).toMatchObject({
      filterScopeText: "Filtering all 4 rows",
      loadAllAction: undefined,
      loadedCountText: "1 / 4",
    });
  });

  it("keeps only loaded counts for complete unfiltered pages and propagates loading state", () => {
    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "",
        page: objectPage({ loading: true, rows: rows(5) }),
        visibleRowCount: 5,
      }),
    ).toEqual({
      filterScopeText: undefined,
      loadAllAction: undefined,
      loadedCountText: "5 / 5",
      loading: true,
    });
  });
});

function objectPage(patch: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    fullyLoaded: true,
    isTruncated: false,
    loading: false,
    rows: [],
    status: "End of prefix.",
    ...patch,
  };
}

function rows(count: number): ObjectRow[] {
  return Array.from({ length: count }, (_, index) => ({
    displayName: `item-${index.toString()}.txt`,
    id: `object:item-${index.toString()}.txt`,
    key: `item-${index.toString()}.txt`,
    type: "object",
  }));
}
