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

    expect(model.loadAllAction).toEqual({
      ariaLabel: "Load all rows",
      busy: false,
      disabled: false,
      kind: "request",
      label: "Load all",
      reason: "manual",
    });
    expect(model.loadedCountAriaLabel).toBe("3 loaded rows");
    expect(model.loadedCountText).toBe("3 loaded");
  });

  it("builds filter load-all affordances for partial filtered pages", () => {
    const model = buildWorkspaceToolbarLoadStatusModel({
      filterText: "readme",
      page: objectPage({ fullyLoaded: false, isTruncated: true, rows: rows(1_200) }),
      visibleRowCount: 2,
    });

    expect(model.loadAllAction?.ariaLabel).toBe("Load all and filter");
    expect(model.loadAllAction?.kind).toBe("request");
    expect(model.loadAllAction?.label).toBe("Load all and filter");
    expect(model.loadAllAction?.reason).toBe("filter");
    expect(model.loadedCountAriaLabel).toBe("2 visible of 1,200 loaded rows");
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
      loadAllAction: undefined,
      loadedCountAriaLabel: "1 visible of 4 loaded rows",
      loadedCountText: "1 / 4",
    });
  });

  it("turns the load-all action into cancel and canceling states", () => {
    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "",
        loadAllRequest: { canceling: false, loadedCount: 5, requestId: "load-all-1" },
        page: objectPage({ loading: true, rows: rows(5) }),
        visibleRowCount: 5,
      }),
    ).toEqual({
      loadAllAction: {
        ariaLabel: "Cancel load all rows",
        busy: true,
        disabled: false,
        kind: "cancel",
        label: "Cancel load all",
      },
      loadedCountAriaLabel: "5 loaded rows",
      loadedCountText: "5 loaded",
    });

    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "",
        loadAllRequest: { canceling: true, loadedCount: 5, requestId: "load-all-1" },
        page: objectPage({ loading: true, rows: rows(5) }),
        visibleRowCount: 5,
      }).loadAllAction,
    ).toEqual({
      ariaLabel: "Canceling load all rows",
      busy: true,
      disabled: true,
      kind: "cancel",
      label: "Canceling",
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
