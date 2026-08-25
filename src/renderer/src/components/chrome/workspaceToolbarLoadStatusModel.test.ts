import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { buildWorkspaceToolbarLoadStatusModel } from "./workspaceToolbarLoadStatusModel.js";

describe("workspaceToolbarLoadStatusModel", () => {
  it("builds manual load-all affordances for partial unfiltered pages", () => {
    const model = buildWorkspaceToolbarLoadStatusModel({
      filterText: "",
      page: objectPage({ fullyLoaded: false, isTruncated: true, rows: rows(3) }),
    });

    expect(model.loadAllAction).toEqual({
      description: undefined,
      ariaLabel: "Load all rows",
      busy: false,
      disabled: false,
      kind: "request",
      label: "Load all",
      reason: "manual",
      title: "About 1,003 objects, 2 LIST requests, and 313.4 KiB RAM may be needed.",
    });
  });

  it("builds filter load-all affordances for partial filtered pages", () => {
    const model = buildWorkspaceToolbarLoadStatusModel({
      filterText: "readme",
      page: objectPage({ fullyLoaded: false, isTruncated: true, rows: rows(1_200) }),
    });

    expect(model.loadAllAction).toEqual({
      description:
        "Filter searches loaded rows only. Load all rows to include any remaining matches.",
      ariaLabel: "Load all rows to expand filter results",
      busy: false,
      disabled: false,
      kind: "request",
      label: "Load all",
      reason: "filter",
      title:
        "Filter searches loaded rows only. About 4,800 objects, 5 LIST requests, and 1.46 MiB RAM may be needed.",
    });
  });

  it("omits load-all affordances for complete pages", () => {
    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "readme",
        page: objectPage({ fullyLoaded: true, rows: rows(4) }),
      }),
    ).toEqual({ loadAllAction: undefined });
  });

  it("turns the load-all action into cancel and canceling states", () => {
    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "",
        loadAllRequest: { canceling: false, loadedCount: 5, requestId: "load-all-1" },
        page: objectPage({ loading: true, rows: rows(5) }),
      }),
    ).toEqual({
      loadAllAction: {
        ariaLabel: "Cancel load all rows",
        busy: true,
        disabled: false,
        kind: "cancel",
        label: "Cancel load all",
      },
    });

    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "",
        loadAllRequest: { canceling: true, loadedCount: 5, requestId: "load-all-1" },
        page: objectPage({ loading: true, rows: rows(5) }),
      }).loadAllAction,
    ).toEqual({
      ariaLabel: "Canceling load all rows",
      busy: true,
      disabled: true,
      kind: "cancel",
      label: "Canceling",
    });
  });

  it("treats whitespace-only drafts as an unfiltered page", () => {
    expect(
      buildWorkspaceToolbarLoadStatusModel({
        filterText: "   ",
        page: objectPage({ fullyLoaded: false, isTruncated: true, rows: rows(3) }),
      }).loadAllAction,
    ).toMatchObject({ ariaLabel: "Load all rows", reason: "manual" });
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
