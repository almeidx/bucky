import { describe, expect, it } from "vitest";
import { optimisticRenameTarget } from "./optimisticRenameTargetState.js";
import { renameDialog, renamePlan, row } from "./optimisticRenameStateTestHelpers.js";

describe("optimisticRenameTargetState", () => {
  it("derives a single-object optimistic rename target", () => {
    expect(optimisticRenameTarget(renameDialog(), row, renamePlan())).toEqual({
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
