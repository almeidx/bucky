import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  createHarness,
  objectPage,
  operationReport,
  source,
  tab,
  uploadDialog,
  type ChooseUploadPaths,
  type StartUpload,
} from "./uploadActionRunnerTestHelpers.js";
import { STALE_UPLOAD_TARGET_STATUS } from "./uploadStaleGuards.js";

describe("uploadActionRunner", () => {
  describe("requestUpload", () => {
    it("does not request uploads without a default or explicit source", async () => {
      const harness = createHarness({ activeTab: undefined });

      await harness.actions.requestUpload();

      expect(harness.api.chooseUploadPaths).not.toHaveBeenCalled();
      // Asked for the active tab to resolve a default source, and found none.
      expect(harness.latestActiveTab).toHaveBeenCalledOnce();
      expect(harness.setDialog).not.toHaveBeenCalled();
      expect(harness.setObjectPage).not.toHaveBeenCalled();
      expect(harness.dialog).toEqual({ kind: "none" });
    });

    it("opens an upload dialog from provided paths and explicit sources", async () => {
      const harness = createHarness();

      await harness.actions.requestUpload(
        [
          { path: "", kind: "file" },
          { path: "/tmp/new.json", kind: "file" },
          { path: " ", kind: "directory" },
        ],
        source,
      );

      expect(harness.api.chooseUploadPaths).not.toHaveBeenCalled();
      expect(harness.latestActiveTab).toHaveBeenCalledOnce();
      expect(harness.dialog).toEqual(
        uploadDialog({ entries: [{ path: "/tmp/new.json", kind: "file" }] }),
      );
      expect(harness.page).toEqual(objectPage());
    });

    it("opens an upload dialog from picker selections", async () => {
      const harness = createHarness();

      await harness.actions.requestUpload();

      expect(harness.api.chooseUploadPaths).toHaveBeenCalledOnce();
      expect(harness.dialog).toEqual(
        uploadDialog({ entries: [{ path: "/tmp/new.json", kind: "file" }] }),
      );
    });

    it("ignores picker selections with no usable paths", async () => {
      const harness = createHarness({
        api: {
          chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => [
            { path: "", kind: "file" },
            { path: " ", kind: "directory" },
            { path: "\t", kind: "file" },
          ]),
        },
      });

      await harness.actions.requestUpload();

      expect(harness.api.chooseUploadPaths).toHaveBeenCalledOnce();
      expect(harness.dialog).toEqual({ kind: "none" });
      expect(harness.setDialog).not.toHaveBeenCalled();
      expect(harness.setObjectPage).not.toHaveBeenCalled();
    });

    it("records picker failures on the current object page", async () => {
      const harness = createHarness({
        api: {
          chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
            throw new Error("Portal picker unavailable.");
          }),
        },
      });

      await harness.actions.requestUpload();

      expect(harness.dialog).toEqual({ kind: "none" });
      expect(harness.page.status).toBe("Upload file selection failed: Portal picker unavailable.");
    });

    it("closes stale upload requests after picker success or failure", async () => {
      let latestTab: ReturnType<typeof tab> | undefined = tab();
      const staleSuccess = createHarness({
        api: {
          chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
            latestTab = tab({ prefix: "other/" });
            return [{ path: "/tmp/new.json", kind: "file" }];
          }),
        },
        latestActiveTab: () => latestTab,
      });

      await staleSuccess.actions.requestUpload();

      expect(staleSuccess.dialog).toEqual({ kind: "none" });
      expect(staleSuccess.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);

      latestTab = tab();
      const staleFailure = createHarness({
        api: {
          chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
            latestTab = undefined;
            throw new Error("Portal picker unavailable.");
          }),
        },
        latestActiveTab: () => latestTab,
      });

      await staleFailure.actions.requestUpload();

      expect(staleFailure.dialog).toEqual({ kind: "none" });
      expect(staleFailure.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);
    });

    it("keeps the newest same-target picker review when an older picker settles later", async () => {
      const older = Promise.withResolvers<Awaited<ReturnType<ChooseUploadPaths>>>();
      const newer = Promise.withResolvers<Awaited<ReturnType<ChooseUploadPaths>>>();
      const chooseUploadPaths = vi
        .fn<ChooseUploadPaths>()
        .mockImplementationOnce(() => older.promise)
        .mockImplementationOnce(() => newer.promise);
      const harness = createHarness({ api: { chooseUploadPaths } });

      const olderRequest = harness.actions.requestUpload();
      const newerRequest = harness.actions.requestUpload();
      newer.resolve([{ path: "/tmp/newer.json", kind: "file" }]);
      await newerRequest;
      older.resolve([{ path: "/tmp/older.json", kind: "file" }]);
      await olderRequest;

      expect(harness.dialog).toEqual(
        uploadDialog({ entries: [{ path: "/tmp/newer.json", kind: "file" }] }),
      );
      expect(harness.setDialog).toHaveBeenCalledOnce();
    });
  });

  describe("confirmUpload", () => {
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

    it("does not start uploads with duplicate derived destinations", async () => {
      const dialog = uploadDialog({
        entries: [
          { path: "/tmp/alpha/report.json", kind: "file" },
          { path: "/tmp/beta/report.json", kind: "file" },
        ],
      });
      const harness = createHarness({ dialog });

      await harness.actions.confirmUpload();

      expect(harness.api.startUpload).not.toHaveBeenCalled();
      expect(harness.dialog).toEqual(dialog);
      expect(harness.page).toEqual(objectPage());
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
      const harness = createHarness({
        dialog: uploadDialog(),
        api: {
          startUpload: vi.fn<StartUpload>(async () => {
            throw new Error("Upload queue unavailable.");
          }),
        },
      });

      await harness.actions.confirmUpload();

      expect(harness.api.startUpload).toHaveBeenCalledOnce();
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
      expect(harness.dialog).toEqual({ kind: "none" });
      expect(harness.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);
    });
  });
});
