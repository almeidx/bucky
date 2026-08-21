import { patchTabSelectionInState } from "../tabSelectionPatch.js";
import { describe, expect, it } from "vitest";
import type { ObjectRow, TabId } from "../../../../../../shared/types.js";
import { optimisticRenameInspectorDetails } from "./optimisticRenameActionRunner.js";
import {
  optimisticRenameLoadedRowsDecision,
  optimisticRenameObjectPage,
} from "./optimisticRenameLoadedRowsState.js";
import { optimisticRenameSelectionPatch } from "./optimisticRenameSelectionState.js";
import {
  RENAME_DESTINATION_LOADED_STATUS,
  RENAME_QUEUED_STATUS,
  RENAME_UPDATED_LOADED_ROW_STATUS,
} from "./optimisticRenameStatusMessages.js";
import { optimisticRenameTarget } from "./optimisticRenameTargetState.js";
import {
  appState,
  browseTab,
  destinationRow,
  headDetails,
  objectPage,
  renameDialog,
  renamePlan,
  row,
  siblingRow,
  source,
  tabId,
} from "./optimisticRenameStateTestHelpers.js";

const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

describe("optimisticRenameTargetState", () => {
  it("derives a single-object optimistic rename target", () => {
    expect(target).toEqual({
      destinationBucket: "example-backups",
      destinationKey: "api/renamed.json",
      destinationId: "object:api/renamed.json",
      renamedRow: {
        ...row,
        id: "object:api/renamed.json",
        key: "api/renamed.json",
        displayName: "renamed.json",
      },
      sourceId: "object:api/schema.json",
    });
  });

  it("returns undefined when the plan has no rename items", () => {
    expect(optimisticRenameTarget(renameDialog(), row, { ...renamePlan(), items: [] })).toBe(
      undefined,
    );
  });

  it("falls back to the source bucket when the plan destination bucket is empty", () => {
    expect(
      optimisticRenameTarget(renameDialog(), row, { ...renamePlan(), destinationBucket: "" }),
    ).toMatchObject({
      destinationBucket: "example-backups",
      destinationKey: "api/renamed.json",
    });
  });
});

describe("optimisticRenameInspectorState", () => {
  it("retargets inspector details for the renamed object key", () => {
    const details = headDetails(row.key);

    expect(
      optimisticRenameInspectorDetails(details, row.key, "api/renamed space.json", source.bucket),
    ).toEqual({
      ...details,
      key: "api/renamed space.json",
      escapedKey: "api/renamed space.json",
      s3Uri: "s3://example-backups/api/renamed space.json",
    });
  });

  it("returns the original details object for nonmatching keys", () => {
    const details = headDetails(row.key);

    expect(
      optimisticRenameInspectorDetails(
        details,
        "api/other.json",
        "api/renamed.json",
        source.bucket,
      ),
    ).toBe(details);
  });

  it("returns undefined when no inspector details are loaded", () => {
    expect(
      optimisticRenameInspectorDetails(undefined, row.key, "api/renamed.json", source.bucket),
    ).toBeUndefined();
  });
});

describe("optimisticRenameLoadedRowsState", () => {
  it.each([
    {
      caseName: "queues when the source row is not loaded",
      loadedRows: [siblingRow],
      policy: "cancel",
      expectedDecision: { kind: "queued", status: RENAME_QUEUED_STATUS },
    },
    {
      caseName: "reports loaded destination conflicts for non-overwrite policy",
      loadedRows: [row, destinationRow],
      policy: "cancel",
      expectedDecision: { kind: "destination-loaded", status: RENAME_DESTINATION_LOADED_STATUS },
    },
    {
      caseName: "replaces loaded source and destination rows for overwrite policy",
      loadedRows: [row, destinationRow],
      policy: "overwrite",
      expectedDecision: { kind: "replace", target },
    },
    {
      caseName: "replaces source-only loaded rows even with a non-overwrite policy",
      loadedRows: [row, siblingRow],
      policy: "cancel",
      expectedDecision: { kind: "replace", target },
    },
  ] satisfies {
    caseName: string;
    loadedRows: ObjectRow[];
    policy: "cancel" | "overwrite";
    expectedDecision: unknown;
  }[])("$caseName", ({ loadedRows, policy, expectedDecision }) => {
    expect(optimisticRenameLoadedRowsDecision(objectPage(loadedRows), target, policy)).toEqual(
      expectedDecision,
    );
  });

  it("replaces source rows and drops overwritten destination rows", () => {
    expect(
      optimisticRenameObjectPage(objectPage([row, siblingRow, destinationRow]), target),
    ).toEqual({
      ...objectPage([row, siblingRow, destinationRow]),
      rows: [target.renamedRow, siblingRow],
      status: RENAME_UPDATED_LOADED_ROW_STATUS,
    });
  });
});

describe("optimisticRenameSelectionState", () => {
  it("builds selection patches for selected source rows", () => {
    const tab = browseTab({
      selectedKeys: [row.key, siblingRow.key],
      selectedRowIds: [row.id, siblingRow.id],
    });

    expect(optimisticRenameSelectionPatch(tab, [row, siblingRow], target)).toEqual({
      selectedKeys: ["api/renamed.json", "api/readme.md"],
      selectedRowIds: ["object:api/renamed.json", "object:api/readme.md"],
    });
  });

  it("returns undefined when the source row is not selected", () => {
    expect(
      optimisticRenameSelectionPatch(
        browseTab({ selectedKeys: [siblingRow.key], selectedRowIds: [siblingRow.id] }),
        [row, siblingRow],
        target,
      ),
    ).toBeUndefined();
  });

  it("falls back to selected keys when selected row ids are absent", () => {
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
