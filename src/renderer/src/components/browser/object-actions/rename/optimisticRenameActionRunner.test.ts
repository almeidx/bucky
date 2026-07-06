import { describe, expect, it } from "vitest";
import {
  RENAME_DESTINATION_LOADED_STATUS,
  RENAME_QUEUED_STATUS,
} from "./optimisticRenameStatusMessages.js";
import {
  createHarness,
  destinationRow,
  objectPage,
  renameDialog,
  renamePlan,
  row,
  siblingRow,
} from "./optimisticRenameActionRunnerTestHelpers.js";

describe("optimisticRenameActionRunner", () => {
  it("does nothing without an active matching source", async () => {
    const harness = createHarness({ latestActiveTab: () => undefined });

    await harness.actions.applyOptimisticSingleObjectRename(renameDialog(), row, renamePlan());

    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(harness.renamePreviewKey).not.toHaveBeenCalled();
  });

  it("queues cross-bucket single-object renames without local row mutation", async () => {
    const harness = createHarness();

    await harness.actions.applyOptimisticSingleObjectRename(
      renameDialog(),
      row,
      renamePlan({ destinationBucket: "archive-bucket" }),
    );

    expect(harness.page.rows).toEqual([row, siblingRow]);
    expect(harness.page.status).toBe(RENAME_QUEUED_STATUS);
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.renamePreviewKey).not.toHaveBeenCalled();
  });

  it("keeps loaded rows unchanged when a non-overwrite destination is already loaded", async () => {
    const harness = createHarness({ page: objectPage([row, destinationRow]) });

    await harness.actions.applyOptimisticSingleObjectRename(
      renameDialog({ remoteConflictPolicy: "cancel" }),
      row,
      renamePlan({ remoteConflictPolicy: "cancel" }),
    );

    expect(harness.page.rows).toEqual([row, destinationRow]);
    expect(harness.page.status).toBe(RENAME_DESTINATION_LOADED_STATUS);
    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(harness.updateTab).not.toHaveBeenCalled();
  });
});
