import { describe, expect, it, vi } from "vitest";
import { optimisticDeleteLoadedRowsStatus } from "./optimisticDeleteState.js";
import { type UpdateTab, createHarness } from "./optimisticDeleteActionRunnerHarness.js";
import {
  appState,
  browseTab,
  deletedPrefixChildRow,
  deletedPrefixRow,
  deletedRow,
  keptRow,
  source,
} from "./optimisticDeleteActionRunnerTestFixtures.js";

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

  it("persists selection cleanup after local optimistic deletion", async () => {
    const harness = createHarness();

    await harness.actions.applyOptimisticDelete(source, [deletedRow.key], ["logs/"]);

    expect(harness.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        selectedKeys: [keptRow.key],
        selectedRowIds: [keptRow.id],
      }),
    );
    expect(harness.appliedSnapshots).toHaveLength(2);
    expect(harness.appliedSnapshots[0]!.state.tabs[0]).toMatchObject({
      selectedKeys: [keptRow.key],
      selectedRowIds: [keptRow.id],
    });
  });

  it("skips selection persistence when selected rows are unchanged", async () => {
    const harness = createHarness({
      activeTab: browseTab({ selectedKeys: [keptRow.key], selectedRowIds: [keptRow.id] }),
    });

    await harness.actions.applyOptimisticDelete(source, [deletedRow.key], []);

    expect(harness.page.rows).toEqual([keptRow, deletedPrefixRow, deletedPrefixChildRow]);
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(0);
    expect(harness.closeContextMenus).toHaveBeenCalledTimes(1);
  });

  it("does not apply stale persisted selection state after updateTab returns", async () => {
    const staleTab = browseTab({
      prefix: "other/",
      selectedKeys: [keptRow.key],
      selectedRowIds: [keptRow.id],
    });
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => appState([staleTab])),
    });

    await harness.actions.applyOptimisticDelete(source, [deletedRow.key], ["logs/"]);

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]!.state.tabs[0]).toMatchObject({
      selectedKeys: [keptRow.key],
      selectedRowIds: [keptRow.id],
    });
  });

  it("records selection cleanup failures on the optimistic object page", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => {
        throw new Error("State store offline.");
      }),
    });

    await harness.actions.applyOptimisticDelete(source, [deletedRow.key], ["logs/"]);

    expect(harness.page.status).toBe(
      "Delete queued, but selection cleanup failed: State store offline.",
    );
    expect(harness.inspector).toBeUndefined();
    expect(harness.clearDeletedPreviewState).toHaveBeenCalledWith(expect.any(Set), ["logs/"]);
  });
});
