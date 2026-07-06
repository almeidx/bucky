import { describe, expect, it } from "vitest";
import {
  optimisticRenameLoadedRowsDecision,
  optimisticRenameObjectPage,
} from "./optimisticRenameLoadedRowsState.js";
import {
  RENAME_DESTINATION_LOADED_STATUS,
  RENAME_QUEUED_STATUS,
  RENAME_UPDATED_LOADED_ROW_STATUS,
} from "./optimisticRenameStatusMessages.js";
import { optimisticRenameTarget } from "./optimisticRenameTargetState.js";
import {
  destinationRow,
  objectPage,
  renameDialog,
  renamePlan,
  row,
  siblingRow,
} from "./optimisticRenameStateTestHelpers.js";

describe("optimisticRenameLoadedRowsState", () => {
  it("queues when the source row is not loaded", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(optimisticRenameLoadedRowsDecision(objectPage([siblingRow]), target, "cancel")).toEqual({
      kind: "queued",
      status: RENAME_QUEUED_STATUS,
    });
  });

  it("reports loaded destination conflicts for non-overwrite policy", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(
      optimisticRenameLoadedRowsDecision(objectPage([row, destinationRow]), target, "cancel"),
    ).toEqual({
      kind: "destination-loaded",
      status: RENAME_DESTINATION_LOADED_STATUS,
    });
  });

  it("replaces loaded source and destination rows for overwrite policy", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(
      optimisticRenameLoadedRowsDecision(objectPage([row, destinationRow]), target, "overwrite"),
    ).toEqual({ kind: "replace", target });
  });

  it("replaces source-only loaded rows even with a non-overwrite policy", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(
      optimisticRenameLoadedRowsDecision(objectPage([row, siblingRow]), target, "cancel"),
    ).toEqual({
      kind: "replace",
      target,
    });
  });

  it("replaces source rows and drops overwritten destination rows", () => {
    const target = optimisticRenameTarget(renameDialog(), row, renamePlan())!;

    expect(
      optimisticRenameObjectPage(objectPage([row, siblingRow, destinationRow]), target),
    ).toEqual({
      ...objectPage([row, siblingRow, destinationRow]),
      rows: [target.renamedRow, siblingRow],
      status: RENAME_UPDATED_LOADED_ROW_STATUS,
    });
  });
});
