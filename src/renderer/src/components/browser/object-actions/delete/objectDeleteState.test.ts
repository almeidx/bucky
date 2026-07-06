import { describe, expect, it } from "vitest";
import type { ConnectionId, ObjectRow, TabId } from "../../../../../../shared/types.js";
import type { DialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";
import {
  DELETE_SELECTION_CHANGED_STATUS,
  closeMatchingDeleteDialog,
  confirmDeleteDialogState,
  deleteStartFailedStatus,
  isConfirmDeleteDialogSubmittable,
  objectDeleteRequestForRows,
  staleDeleteSelectionObjectPage,
} from "./objectDeleteState.js";

const source = {
  tabId: "tab-1" as TabId,
  connectionId: "connection-1" as ConnectionId,
  bucket: "example-backups",
  prefix: "docs/",
};

const objectRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 1024,
};

const prefixRow: ObjectRow = {
  id: "prefix:docs/photos/",
  type: "prefix",
  key: "docs/photos/",
  displayName: "photos",
};

const folderMarkerRow: ObjectRow = {
  id: "object:docs/empty-folder/",
  type: "object",
  key: "docs/empty-folder/",
  displayName: "empty-folder/",
};

describe("objectDeleteState", () => {
  it("builds delete requests from object and prefix rows", () => {
    expect(objectDeleteRequestForRows([objectRow, prefixRow, folderMarkerRow])).toEqual({
      keys: ["docs/report.txt", "docs/empty-folder/"],
      prefixes: ["docs/photos/"],
    });
    expect(objectDeleteRequestForRows([])).toBeUndefined();
  });

  it("builds confirmation dialog state with delete-plan warnings", () => {
    const dialog = confirmDeleteDialogState(
      source,
      { keys: [objectRow.key], prefixes: [prefixRow.key] },
      true,
    );

    expect(dialog).toMatchObject({
      kind: "confirm-delete",
      keys: [objectRow.key],
      prefixes: [prefixRow.key],
      source,
      typed: "",
      plan: {
        level: "typed",
        typedValue: prefixRow.key,
        versioningWarning:
          "This bucket appears versioned. Delete creates a delete marker and does not purge previous versions.",
      },
    });
  });

  it("requires typed confirmation only for typed delete plans", () => {
    const typedDialog = confirmDeleteDialogState(
      source,
      { keys: [], prefixes: [prefixRow.key] },
      false,
    );
    const multiPrefixDialog = confirmDeleteDialogState(
      source,
      { keys: [], prefixes: [prefixRow.key, "docs/configs/"] },
      false,
    );
    const plainDialog = confirmDeleteDialogState(
      source,
      { keys: [objectRow.key], prefixes: [] },
      false,
    );

    expect(isConfirmDeleteDialogSubmittable(typedDialog)).toBe(false);
    expect(isConfirmDeleteDialogSubmittable({ ...typedDialog, typed: prefixRow.key })).toBe(true);
    expect(multiPrefixDialog.plan.typedValue).toBe(source.bucket);
    expect(isConfirmDeleteDialogSubmittable({ ...multiPrefixDialog, typed: source.bucket })).toBe(
      true,
    );
    expect(isConfirmDeleteDialogSubmittable(plainDialog)).toBe(true);
  });

  it("closes only matching delete dialogs", () => {
    const dialog = confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
    const unrelated: DialogState = { kind: "none" };

    expect(
      closeMatchingDeleteDialog(dialog, source, { keys: [objectRow.key], prefixes: [] }),
    ).toEqual({
      kind: "none",
    });
    expect(
      closeMatchingDeleteDialog(dialog, source, { keys: ["docs/other.txt"], prefixes: [] }),
    ).toBe(dialog);
    expect(
      closeMatchingDeleteDialog(unrelated, source, { keys: [objectRow.key], prefixes: [] }),
    ).toBe(unrelated);
  });

  it("builds stale-selection and start-failure statuses", () => {
    expect(staleDeleteSelectionObjectPage(objectPage([objectRow]))).toEqual({
      ...objectPage([objectRow]),
      status: DELETE_SELECTION_CHANGED_STATUS,
    });
    expect(deleteStartFailedStatus(new Error("Delete queue unavailable."))).toBe(
      "Delete start failed: Delete queue unavailable.",
    );
  });
});

function objectPage(rows: ObjectRow[] = []): ObjectPageState {
  return {
    rows,
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}
