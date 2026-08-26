import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../../shared/types.js";
import type { DialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";
import {
  closeStaleRenameDialog,
  renameSelectionChangedStatus,
  renameStartFailedStatus,
} from "./objectRenameDialogLifecycleState.js";
import { buildObjectRenameDialogState } from "./objectRenameDialogState.js";
import { objectRenamePlanForDialog } from "./objectRenameActionRunner.js";
import {
  applyObjectPageUpdate,
  browseTab,
  objectPage,
  objectRow,
  prefixRow,
  renameDialog,
  source,
} from "./objectRenameActionHelpersTestHelpers.js";

const videosPrefixRow: ObjectRow = {
  ...prefixRow,
  id: "prefix:docs/videos/",
  key: "docs/videos/",
  displayName: "videos",
};

describe("objectRenameDialogState", () => {
  it("returns no dialog without a source or rows", () => {
    expect(buildObjectRenameDialogState({ rows: [objectRow], source: undefined })).toBeUndefined();
    expect(buildObjectRenameDialogState({ rows: [], source })).toBeUndefined();
  });

  it("builds a single-object rename dialog only for move single-object mode", () => {
    expect(
      buildObjectRenameDialogState({
        mode: "single-object",
        rows: [objectRow],
        source,
      }),
    ).toMatchObject({
      kind: "rename",
      destinationBucket: "source-bucket",
      destinationPrefix: "docs/",
      operation: "move",
      remoteConflictPolicy: "cancel",
      singleObjectName: "report.txt",
      typed: "",
      typedTarget: undefined,
      typedValue: undefined,
    });
    expect(
      buildObjectRenameDialogState({
        mode: "single-object",
        operation: "copy",
        rows: [objectRow],
        source,
      })?.singleObjectName,
    ).toBeUndefined();
  });

  it.each([
    {
      caseName: "uses prefix typed confirmation for one selected prefix",
      rows: [prefixRow],
      expectedTypedTarget: "prefix",
      expectedTypedValue: "docs/photos/",
    },
    {
      caseName: "uses bucket typed confirmation for multiple selected prefixes",
      rows: [prefixRow, videosPrefixRow],
      expectedTypedTarget: "bucket",
      expectedTypedValue: "source-bucket",
    },
  ])("$caseName", ({ rows, expectedTypedTarget, expectedTypedValue }) => {
    expect(buildObjectRenameDialogState({ rows, source })).toMatchObject({
      typedTarget: expectedTypedTarget,
      typedValue: expectedTypedValue,
    });
  });

  it("passes selected rows through unchanged", () => {
    const rows = [{ ...objectRow, id: "object:docs/a.txt" }, prefixRow];
    expect(buildObjectRenameDialogState({ operation: "copy", rows, source })?.rows).toBe(rows);
  });
});

describe("object rename dialog lifecycle helpers", () => {
  it("formats rename status messages consistently", () => {
    const copyDialog = renameDialog({ operation: "copy", singleObjectName: undefined });
    const moveDialog = renameDialog({ singleObjectName: undefined });
    const singleObjectDialog = renameDialog();

    expect(renameSelectionChangedStatus(copyDialog)).toBe(
      "Copy selection changed. Select the items again to copy.",
    );
    expect(renameSelectionChangedStatus(moveDialog)).toBe(
      "Move selection changed. Select the items again to move.",
    );
    expect(renameSelectionChangedStatus(singleObjectDialog)).toBe(
      "Rename selection changed. Select the items again to rename or move.",
    );
    expect(renameStartFailedStatus(copyDialog, new Error("access denied"))).toBe(
      "Copy could not be queued: access denied",
    );
    expect(renameStartFailedStatus(moveDialog, new Error("access denied"))).toBe(
      "Move could not be queued: access denied",
    );
    expect(renameStartFailedStatus(singleObjectDialog, new Error("access denied"))).toBe(
      "Rename start failed: access denied",
    );
  });

  it("closes stale rename dialogs and marks the object page stale", () => {
    const dialog = renameDialog();
    let dialogState: DialogState = dialog;
    let page: ObjectPageState = objectPage();

    const closed = closeStaleRenameDialog({
      dialog,
      latestActiveTab: () => browseTab({ prefix: "other/" }),
      setDialog: (update) => {
        dialogState = typeof update === "function" ? update(dialogState) : update;
      },
      setObjectPage: (update) => {
        page = applyObjectPageUpdate(page, update);
      },
    });

    expect(closed).toBe(true);
    expect(dialogState).toEqual({ kind: "none" });
    expect(page.status).toBe("Rename selection changed. Select the items again to rename or move.");
  });

  it("keeps active rename dialogs open", () => {
    const dialog = renameDialog();
    let mutated = false;

    const closed = closeStaleRenameDialog({
      dialog,
      latestActiveTab: () => browseTab(),
      setDialog: () => {
        mutated = true;
      },
      setObjectPage: () => {
        mutated = true;
      },
    });

    expect(closed).toBe(false);
    expect(mutated).toBe(false);
  });
});

describe("object rename plan helpers", () => {
  it("builds single-object rename plans from rename dialogs", () => {
    const result = objectRenamePlanForDialog(
      renameDialog({ singleObjectName: "renamed.txt", remoteConflictPolicy: "overwrite" }),
    );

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
