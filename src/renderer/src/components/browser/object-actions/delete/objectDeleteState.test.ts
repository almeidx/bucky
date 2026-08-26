import { describe, expect, it } from "vitest";
import type { ConnectionId, ObjectRow, TabId } from "../../../../../../shared/types.js";
import type { DialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";
import {
  DELETE_LOCATION_CHANGED_STATUS,
  closeMatchingDeleteDialog,
  confirmDeleteDialogState,
  deleteStartFailedStatus,
  isConfirmDeleteDialogSubmittable,
  objectDeleteRequestForRows,
  staleDeleteLocationObjectPage,
  updateDeleteDialogVersioning,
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
  id: "folder-marker:docs/empty-folder/",
  type: "folder-marker",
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
      [objectRow, prefixRow],
      7,
      "versioned",
    );

    expect(dialog).toMatchObject({
      kind: "confirm-delete",
      attemptId: 7,
      keys: [objectRow.key],
      prefixes: [prefixRow.key],
      source,
      typed: "",
      versioningStatus: "versioned",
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
      [prefixRow],
      8,
      "unversioned",
    );
    const multiPrefixDialog = confirmDeleteDialogState(
      source,
      { keys: [], prefixes: [prefixRow.key, "docs/configs/"] },
      [prefixRow, { ...prefixRow, key: "docs/configs/" }],
      9,
      "unversioned",
    );
    const plainDialog = confirmDeleteDialogState(
      source,
      { keys: [objectRow.key], prefixes: [] },
      [objectRow],
      10,
      "unversioned",
    );

    expect(isConfirmDeleteDialogSubmittable(typedDialog)).toBe(false);
    expect(isConfirmDeleteDialogSubmittable({ ...typedDialog, typed: prefixRow.key })).toBe(true);
    expect(multiPrefixDialog.plan.typedValue).toBe(source.bucket);
    expect(isConfirmDeleteDialogSubmittable({ ...multiPrefixDialog, typed: source.bucket })).toBe(
      true,
    );
    expect(isConfirmDeleteDialogSubmittable(plainDialog)).toBe(true);
  });

  it("closes and updates only the exact delete attempt", () => {
    const dialog = confirmDeleteDialogState(
      source,
      { keys: [objectRow.key], prefixes: [] },
      [objectRow],
      11,
      "checking",
    );
    const unrelated: DialogState = { kind: "none" };

    expect(closeMatchingDeleteDialog(dialog, 11)).toEqual({
      kind: "none",
    });
    expect(closeMatchingDeleteDialog(dialog, 12)).toBe(dialog);
    expect(closeMatchingDeleteDialog(unrelated, 11)).toBe(unrelated);
    expect(updateDeleteDialogVersioning(dialog, 12, "versioned")).toBe(dialog);
    expect(updateDeleteDialogVersioning(dialog, 11, "unknown")).toMatchObject({
      attemptId: 11,
      plan: { versioningWarning: expect.stringContaining("could not be checked") },
      versioningStatus: "unknown",
    });
  });

  it("builds stale-location and start-failure statuses", () => {
    expect(staleDeleteLocationObjectPage(objectPage([objectRow]))).toEqual({
      ...objectPage([objectRow]),
      status: DELETE_LOCATION_CHANGED_STATUS,
    });
    expect(deleteStartFailedStatus(new Error("Delete queue unavailable."))).toBe(
      "Delete start failed: Delete queue unavailable.",
    );
  });

  it("preserves ordered row types in a bounded confirmation preview", () => {
    const rows = [
      objectRow,
      prefixRow,
      folderMarkerRow,
      { ...objectRow, id: "object:docs/2", key: "docs/2" },
      { ...objectRow, id: "object:docs/3", key: "docs/3" },
      { ...objectRow, id: "object:docs/4", key: "docs/4" },
    ] satisfies ObjectRow[];
    const request = objectDeleteRequestForRows(rows);
    if (!request) {
      throw new Error("Expected a delete request for preview rows.");
    }

    const dialog = confirmDeleteDialogState(source, request, rows, 12, "unversioned");

    expect(dialog.plan).toMatchObject({
      objectCount: 5,
      prefixCount: 1,
      remainingCount: 1,
      preview: [
        { key: objectRow.key, type: "Object" },
        { key: prefixRow.key, type: "Prefix" },
        { key: folderMarkerRow.key, type: "Folder marker" },
        { key: "docs/2", type: "Object" },
        { key: "docs/3", type: "Object" },
      ],
    });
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
