import { describe, expect, it, vi } from "vitest";
import { RENAME_UPDATED_LOADED_ROW_STATUS } from "./optimisticRenameStatusMessages.js";
import {
  appState,
  browseTab,
  createHarness,
  renameDialog,
  renamePlan,
  row,
  type UpdateTab,
} from "./optimisticRenameActionRunnerTestHelpers.js";

describe("optimisticRenameSelectionActionRunner", () => {
  it("replaces the loaded row, cleans up selection, and retargets details and preview", async () => {
    const harness = createHarness();

    await harness.actions.applyOptimisticSingleObjectRename(renameDialog(), row, renamePlan());

    expect(harness.page.rows.map((item) => item.key)).toEqual([
      "api/renamed.json",
      "api/readme.md",
    ]);
    expect(harness.page.status).toBe(RENAME_UPDATED_LOADED_ROW_STATUS);
    expect(harness.focusedRowId).toBe("object:api/renamed.json");
    expect(harness.selectedIndexAnchor).toBeUndefined();
    expect(harness.closeContextMenu).toHaveBeenCalledTimes(1);
    expect(harness.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        selectedKeys: ["api/renamed.json"],
        selectedRowIds: ["object:api/renamed.json"],
      }),
    );
    expect(harness.appliedSnapshots).toHaveLength(2);
    expect(harness.appliedSnapshots[0]!.state.tabs[0]).toMatchObject({
      selectedKeys: ["api/renamed.json"],
      selectedRowIds: ["object:api/renamed.json"],
    });
    expect(harness.inspector?.key).toBe("api/renamed.json");
    expect(harness.renamePreviewKey).toHaveBeenCalledWith(row.key, "api/renamed.json");
  });

  it("does not apply stale persisted selection state after updateTab returns", async () => {
    const staleTab = browseTab({
      prefix: "other/",
      selectedKeys: ["api/renamed.json"],
      selectedRowIds: ["object:api/renamed.json"],
    });
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => appState([staleTab])),
    });

    await harness.actions.applyOptimisticSingleObjectRename(renameDialog(), row, renamePlan());

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]!.state.tabs[0]).toMatchObject({
      selectedKeys: ["api/renamed.json"],
      selectedRowIds: ["object:api/renamed.json"],
    });
  });

  it("does not retarget details or preview after the active source changes during persistence", async () => {
    let activeTab = browseTab({
      selectedKeys: [row.key],
      selectedRowIds: [row.id],
    });
    let resolveUpdate: (state: ReturnType<typeof appState>) => void = () => {};
    const updateTab = vi.fn<UpdateTab>(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        }),
    );
    const harness = createHarness({
      latestActiveTab: () => activeTab,
      updateTab,
    });

    const rename = harness.actions.applyOptimisticSingleObjectRename(
      renameDialog(),
      row,
      renamePlan(),
    );
    expect(updateTab).toHaveBeenCalledOnce();
    activeTab = browseTab({ prefix: "other/" });
    resolveUpdate(
      appState([
        browseTab({
          selectedKeys: ["api/renamed.json"],
          selectedRowIds: ["object:api/renamed.json"],
        }),
      ]),
    );
    await rename;

    expect(harness.inspector?.key).toBe(row.key);
    expect(harness.renamePreviewKey).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(1);
  });

  it("records selection cleanup failures on the optimistic object page", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => {
        throw new Error("State store offline.");
      }),
    });

    await harness.actions.applyOptimisticSingleObjectRename(renameDialog(), row, renamePlan());

    expect(harness.page.status).toBe(
      "Rename queued, but selection cleanup failed: State store offline.",
    );
    expect(harness.inspector?.key).toBe("api/renamed.json");
    expect(harness.renamePreviewKey).toHaveBeenCalledWith(row.key, "api/renamed.json");
  });
});
