import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../../shared/types.js";
import {
  connectionId,
  createHarness,
  objectRow,
  renameDialog,
  source,
} from "./objectRenameActionRunnerTestHelpers.js";

describe("objectRenameActionRunner", () => {
  it("starts single-object renames, applies optimistic state, and closes matching dialogs", async () => {
    const dialog = renameDialog({ remoteConflictPolicy: "overwrite" });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).toHaveBeenCalledOnce();
    expect(harness.api.startRename).toHaveBeenCalledWith(
      connectionId,
      expect.objectContaining({
        operation: "move",
        sourceBucket: source.bucket,
        destinationBucket: source.bucket,
        destinationPrefix: source.prefix,
        remoteConflictPolicy: "overwrite",
        items: [
          expect.objectContaining({
            sourceKey: objectRow.key,
            destinationKey: "docs/archive.txt",
            deleteOriginalAfterCopy: true,
          }),
        ],
        prefixItems: [],
      }),
    );
    expect(harness.applyOptimisticSingleObjectRename).toHaveBeenCalledWith(
      dialog,
      objectRow,
      expect.objectContaining({
        items: [expect.objectContaining({ destinationKey: "docs/archive.txt" })],
      }),
    );
    expect(harness.applyOptimisticSingleObjectRename).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("starts non-single renames without applying single-object optimistic state", async () => {
    const secondRow = {
      ...objectRow,
      id: "object:docs/notes.txt",
      key: "docs/notes.txt",
      displayName: "notes.txt",
    } satisfies ObjectRow;
    const dialog = renameDialog({
      rows: [objectRow, secondRow],
      destinationPrefix: "archive/",
      singleObjectName: undefined,
    });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).toHaveBeenCalledOnce();
    expect(harness.api.startRename).toHaveBeenCalledWith(
      connectionId,
      expect.objectContaining({
        items: [
          expect.objectContaining({ sourceKey: "docs/report.txt" }),
          expect.objectContaining({ sourceKey: "docs/notes.txt" }),
        ],
      }),
    );
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });
});
