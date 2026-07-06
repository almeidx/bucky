import { describe, expect, it } from "vitest";
import { objectRenamePlanForDialog } from "./objectRenamePlanState.js";
import {
  objectRow,
  prefixRow,
  renameDialog,
  source,
} from "./objectRenameActionHelpersTestHelpers.js";

describe("object rename plan helpers", () => {
  it("builds single-object rename plans from rename dialogs", () => {
    const dialog = renameDialog({
      singleObjectName: "renamed.txt",
      remoteConflictPolicy: "overwrite",
    });

    const result = objectRenamePlanForDialog(dialog);

    expect(result.singleObject).toBe(objectRow);
    expect(result.plan).toMatchObject({
      operation: "move",
      sourceBucket: source.bucket,
      destinationBucket: source.bucket,
      destinationPrefix: source.prefix,
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "docs/report.txt",
          destinationKey: "docs/renamed.txt",
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [],
    });
  });

  it("builds multi-row copy plans with prefix items", () => {
    const result = objectRenamePlanForDialog(
      renameDialog({
        rows: [objectRow, prefixRow],
        operation: "copy",
        destinationBucket: "archive-bucket",
        destinationPrefix: "archive/",
        remoteConflictPolicy: "skip",
        singleObjectName: undefined,
      }),
    );

    expect(result.singleObject).toBeUndefined();
    expect(result.plan).toMatchObject({
      operation: "copy",
      sourceBucket: source.bucket,
      destinationBucket: "archive-bucket",
      sourcePrefix: "docs/photos/",
      destinationPrefix: "archive/",
      remoteConflictPolicy: "skip",
      items: [
        {
          sourceKey: "docs/report.txt",
          destinationKey: "archive/report.txt",
          deleteOriginalAfterCopy: false,
        },
      ],
      prefixItems: [
        {
          sourcePrefix: "docs/photos/",
          destinationPrefix: "archive/",
        },
      ],
    });
  });
});
