import { describe, expect, it, vi } from "vitest";
import { STALE_UPLOAD_TARGET_STATUS } from "./uploadStaleGuards.js";
import {
  connectionId,
  createHarness,
  operationReport,
  tab,
  uploadDialog,
  type StartUpload,
} from "./uploadActionRunnerTestHelpers.js";

describe("uploadActionRunner confirm", () => {
  it("does not confirm when the active dialog is not an upload", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmUpload();

    expect(harness.api.startUpload).not.toHaveBeenCalled();
    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("does not start uploads from stale dialogs", async () => {
    const harness = createHarness({
      dialog: uploadDialog(),
      latestActiveTab: () => undefined,
    });

    await harness.actions.confirmUpload();

    expect(harness.api.startUpload).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);
  });

  it("starts uploads, closes the matching dialog, and applies optimistic rows", async () => {
    const harness = createHarness({
      dialog: uploadDialog({
        entries: [{ path: "/tmp/new.json", kind: "file" }],
        conflictPolicy: "skip",
      }),
    });

    await harness.actions.confirmUpload();

    expect(harness.api.startUpload).toHaveBeenCalledOnce();
    expect(harness.api.startUpload).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      prefix: "configs/",
      paths: ["/tmp/new.json"],
      conflictPolicy: "skip",
    });
    expect(harness.latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.rows.map((row) => row.key)).toEqual([
      "configs/app.json",
      "configs/new.json",
    ]);
    expect(harness.page.status).toBe("Upload queued; added 1 loaded row.");
  });

  it("keeps changed dialogs open after successful upload starts", async () => {
    const originalDialog = uploadDialog();
    const changedDialog = uploadDialog({ conflictPolicy: "skip" });
    let changeDialog: (() => void) | undefined;
    const harness = createHarness({
      dialog: originalDialog,
      api: {
        startUpload: vi.fn<StartUpload>(async () => {
          changeDialog?.();
          return operationReport();
        }),
      },
    });
    changeDialog = () => {
      harness.setDialog(changedDialog);
    };

    await harness.actions.confirmUpload();

    expect(harness.api.startUpload).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual(changedDialog);
    expect(harness.page.status).toBe("Upload queued; added 1 loaded row.");
  });

  it("keeps the upload dialog open when starting the upload fails on the same target", async () => {
    const dialog = uploadDialog();
    const harness = createHarness({
      dialog,
      api: {
        startUpload: vi.fn<StartUpload>(async () => {
          throw new Error("Upload queue unavailable.");
        }),
      },
    });

    await harness.actions.confirmUpload();

    expect(harness.api.startUpload).toHaveBeenCalledOnce();
    expect(harness.latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual(
      uploadDialog({ error: "Upload start failed: Upload queue unavailable." }),
    );
    expect(harness.page.status).toBe("Upload start failed: Upload queue unavailable.");
  });

  it("closes stale upload dialogs after failed upload starts", async () => {
    let latestTab: ReturnType<typeof tab> | undefined = tab();
    const harness = createHarness({
      dialog: uploadDialog(),
      latestActiveTab: () => latestTab,
      api: {
        startUpload: vi.fn<StartUpload>(async () => {
          latestTab = tab({ prefix: "other/" });
          throw new Error("Upload queue unavailable.");
        }),
      },
    });

    await harness.actions.confirmUpload();

    expect(harness.api.startUpload).toHaveBeenCalledOnce();
    expect(harness.latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);
  });
});
