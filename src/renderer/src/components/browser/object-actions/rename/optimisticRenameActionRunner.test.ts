import { describe, expect, it } from "vitest";
import { RENAME_QUEUED_STATUS } from "./optimisticRenameStatusMessages.js";
import { createHarness } from "./optimisticRenameActionRunnerHarness.js";
import {
  destinationRow,
  objectPage,
  renameDialog,
  renamePlan,
  row,
} from "./optimisticRenameStateTestHelpers.js";

describe("optimisticRenameActionRunner", () => {
  it("does nothing without an active matching source", async () => {
    const harness = createHarness({ latestActiveTab: () => undefined });

    await harness.actions.applyOptimisticSingleObjectRename(renameDialog(), row, renamePlan());

    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(harness.renamePreviewKey).not.toHaveBeenCalled();
  });

  it.each(["cancel", "skip", "overwrite"] as const)(
    "keeps source, destination, selection, inspector, and preview truthful for queued %s renames",
    async (remoteConflictPolicy) => {
      const harness = createHarness({ page: objectPage([row, destinationRow]) });

      await harness.actions.applyOptimisticSingleObjectRename(
        renameDialog({ remoteConflictPolicy }),
        row,
        renamePlan({ remoteConflictPolicy }),
      );

      expect(harness.page.rows).toEqual([row, destinationRow]);
      expect(harness.page.status).toBe(RENAME_QUEUED_STATUS);
      expect(harness.updateTab).not.toHaveBeenCalled();
      expect(harness.inspector?.key).toBe(row.key);
      expect(harness.renamePreviewKey).not.toHaveBeenCalled();
      expect(harness.closeContextMenu).toHaveBeenCalledOnce();
    },
  );
});
