import { describe, expect, it } from "vitest";
import type { TabId } from "../../../../../../shared/types.js";
import {
  optimisticRenameSelectionPatch,
  patchTabSelectionInState,
} from "./optimisticRenameSelectionState.js";
import { optimisticRenameTarget } from "./optimisticRenameTargetState.js";
import {
  appState,
  browseTab,
  destinationRow,
  renameDialog,
  renamePlan,
  row,
  siblingRow,
  tabId,
} from "./optimisticRenameStateTestHelpers.js";

describe("optimisticRenameSelectionState", () => {
  it("builds selection patches for selected source rows", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;
    const tab = browseTab({
      selectedKeys: [row.key, siblingRow.key],
      selectedRowIds: [row.id, siblingRow.id],
    });
    const patch = optimisticRenameSelectionPatch(tab, [row, siblingRow], target);

    expect(patch).toEqual({
      selectedKeys: ["api/renamed.json", "api/readme.md"],
      selectedRowIds: ["object:api/renamed.json", "object:api/readme.md"],
    });
  });

  it("returns undefined when the source row is not selected", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(
      optimisticRenameSelectionPatch(
        browseTab({ selectedKeys: [siblingRow.key], selectedRowIds: [siblingRow.id] }),
        [row, siblingRow],
        target,
      ),
    ).toBeUndefined();
  });

  it("falls back to selected keys when selected row ids are absent", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(
      optimisticRenameSelectionPatch(
        browseTab({ selectedKeys: [row.key, siblingRow.key], selectedRowIds: [] }),
        [row, siblingRow],
        target,
      ),
    ).toEqual({
      selectedKeys: ["api/renamed.json", "api/readme.md"],
      selectedRowIds: ["object:api/renamed.json", "object:api/readme.md"],
    });
  });

  it("deduplicates selection when the source and destination rows are both selected", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(
      optimisticRenameSelectionPatch(
        browseTab({
          selectedKeys: [row.key, destinationRow.key],
          selectedRowIds: [row.id, destinationRow.id],
        }),
        [row, destinationRow],
        target,
      ),
    ).toEqual({
      selectedKeys: ["api/renamed.json"],
      selectedRowIds: ["object:api/renamed.json"],
    });
  });

  it("patches only the matching tab selection in app state", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;
    const tab = browseTab({
      selectedKeys: [row.key, siblingRow.key],
      selectedRowIds: [row.id, siblingRow.id],
    });
    const patch = optimisticRenameSelectionPatch(tab, [row, siblingRow], target);

    expect(
      patchTabSelectionInState(appState([tab, browseTab({ id: "tab-2" as TabId })]), tabId, patch!),
    ).toEqual(appState([{ ...tab, ...patch }, browseTab({ id: "tab-2" as TabId })]));
  });
});
