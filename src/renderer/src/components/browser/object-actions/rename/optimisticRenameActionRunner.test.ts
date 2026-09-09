import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../../../shared/types.js";
import { RENAME_QUEUED_STATUS } from "./optimisticRenameStatusMessages.js";
import { createHarness } from "./optimisticRenameActionRunnerHarness.js";
import {
  browseTab,
  destinationRow,
  objectPage,
  renameDialog,
  row,
} from "./optimisticRenameStateTestHelpers.js";

describe("optimisticRenameActionRunner", () => {
  it.each([
    { label: "no active tab", tab: undefined },
    { label: "another tab", tab: browseTab({ id: "other-tab" as TabId }) },
    {
      label: "another connection",
      tab: browseTab({ connectionId: "other-connection" as ConnectionId }),
    },
    { label: "another bucket", tab: browseTab({ bucket: "other-bucket" }) },
    { label: "another prefix", tab: browseTab({ prefix: "other/" }) },
  ])("does nothing with $label", async ({ tab }) => {
    const harness = createHarness({ latestActiveTab: () => tab });

    await harness.actions.applyOptimisticSingleObjectRename(renameDialog());

    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.closeContextMenu).not.toHaveBeenCalled();
  });

  it.each(["cancel", "skip", "overwrite"] as const)(
    "keeps loaded rows and selection unchanged for queued %s renames",
    async (remoteConflictPolicy) => {
      const harness = createHarness({ page: objectPage([row, destinationRow]) });

      await harness.actions.applyOptimisticSingleObjectRename(
        renameDialog({ remoteConflictPolicy }),
      );

      expect(harness.page.rows).toEqual([row, destinationRow]);
      expect(harness.page.status).toBe(RENAME_QUEUED_STATUS);
      expect(harness.activeTab.selectedKeys).toEqual([row.key]);
      expect(harness.activeTab.selectedRowIds).toEqual([row.id]);
      expect(harness.closeContextMenu).toHaveBeenCalledOnce();
    },
  );
});
