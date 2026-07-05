import { describe, expect, it } from "vitest";
import { optimisticDeleteLoadedRowsStatus } from "./optimisticDeleteState.js";
import {
  createHarness,
  deletedRow,
  keptRow,
  source,
} from "./optimisticDeleteActionRunnerTestHelpers.js";

describe("optimisticDeleteActionRunner", () => {
  it("does nothing without an active matching source", async () => {
    const harness = createHarness({ latestActiveTab: () => undefined });

    await harness.actions.applyOptimisticDelete(source, [deletedRow.key], []);

    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.closeContextMenus).not.toHaveBeenCalled();
    expect(harness.clearDeletedPreviewState).not.toHaveBeenCalled();
  });

  it("removes loaded rows and clears related UI state", async () => {
    const harness = createHarness();

    await harness.actions.applyOptimisticDelete(source, [deletedRow.key], ["logs/"]);

    expect(harness.page.rows).toEqual([keptRow]);
    expect(harness.page.status).toBe(optimisticDeleteLoadedRowsStatus(3));
    expect(harness.focusedRowId).toBeUndefined();
    expect(harness.selectedIndexAnchor).toBeUndefined();
    expect(harness.closeContextMenus).toHaveBeenCalledTimes(1);
    expect(harness.inspector).toBeUndefined();
    expect(harness.clearDeletedPreviewState).toHaveBeenCalledWith(expect.any(Set), ["logs/"]);
  });
});
