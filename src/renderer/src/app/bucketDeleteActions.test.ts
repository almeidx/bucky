import { describe, expect, it } from "vitest";
import {
  bucket,
  connectionId,
  createHarness,
  deleteDialog,
  source,
} from "./bucketDeleteActionsTestHelpers.js";

describe("bucketDeleteActions", () => {
  it("opens delete confirmations for bucket/source pairs", () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    harness.actions.requestDeleteBucket(bucket(), source);

    expect(harness.dialog).toEqual({
      kind: "confirm-delete-bucket",
      bucket: bucket(),
      source,
      typed: "",
    });
  });

  it("does not confirm when the dialog is not ready", async () => {
    const noDialog = createHarness({ dialog: { kind: "none" } });
    const mistyped = createHarness({
      dialog: deleteDialog({ typed: "example" }),
    });

    await noDialog.actions.confirmDeleteBucket();
    await mistyped.actions.confirmDeleteBucket();

    expect(noDialog.api.deleteBucket).not.toHaveBeenCalled();
    expect(mistyped.api.deleteBucket).not.toHaveBeenCalled();
  });

  it("deletes inactive buckets without clearing the active tab", async () => {
    const harness = createHarness({
      dialog: deleteDialog({ bucket: bucket({ name: "logs" }), typed: "logs" }),
      buckets: [bucket(), bucket({ name: "logs" })],
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).toHaveBeenCalledWith(connectionId, "logs");
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.buckets).toEqual([bucket()]);
    expect(harness.bucketListNotice).toBeUndefined();
    expect(harness.page.status).toBe("Deleted bucket logs.");
  });

  it("clears active deleted buckets and browser detail state", async () => {
    const harness = createHarness({
      dialog: deleteDialog(),
      buckets: [bucket()],
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(harness.api.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: undefined,
        prefix: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
      }),
    );
    expect(harness.applySnapshot).toHaveBeenCalledOnce();
    expect(harness.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(harness.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(harness.page).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Deleted bucket example-backups. Choose a bucket.",
      fullyLoaded: false,
    });
  });
});
