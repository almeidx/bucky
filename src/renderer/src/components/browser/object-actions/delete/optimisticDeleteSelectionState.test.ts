import { describe, expect, it } from "vitest";
import { buildOptimisticDeletePlan } from "./optimisticDeleteState.js";
import {
  browseTab,
  deletedPrefixChildRow,
  deletedRow,
  keptRow,
} from "./optimisticDeleteStateTestHelpers.js";

describe("optimistic delete selection state", () => {
  it("builds selection cleanup from legacy selected-key state", () => {
    const plan = buildOptimisticDeletePlan(
      browseTab({
        selectedKeys: [deletedRow.key, keptRow.key, deletedPrefixChildRow.key],
      }),
      [deletedRow, keptRow, deletedPrefixChildRow],
      [deletedRow.key],
      ["logs/"],
    );

    expect([...plan.removedRowIds]).toEqual([deletedRow.id, deletedPrefixChildRow.id]);
    expect(plan.selectionPatch).toEqual({
      selectedKeys: [keptRow.key],
      selectedRowIds: [keptRow.id],
    });
  });

  it("does not emit selection patches when selection is unchanged", () => {
    expect(
      buildOptimisticDeletePlan(
        browseTab({ selectedKeys: [keptRow.key], selectedRowIds: [keptRow.id] }),
        [deletedRow, keptRow],
        [deletedRow.key],
        [],
      ).selectionPatch,
    ).toBeUndefined();
  });
});
