import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  createHarness,
  downloadDialog,
  objectPage,
} from "./downloadConfirmationRunnerTestHelpers.js";

describe("downloadConfirmationRunner", () => {
  it("does not confirm when the active dialog is not a download", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmDownload();

    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.api.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.api.chooseSavePath).not.toHaveBeenCalled();
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.applyDownloadPreferencesSnapshot).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeStaleDownloadDialog).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeStaleDownloadDialogAfterSnapshot).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeStaleDownloadDialogFor).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });

  it("starts downloads with a trimmed selected destination and closes the dialog", async () => {
    const dialog = downloadDialog({ destination: " /tmp/downloads " });
    const harness = createHarness({ dialog });

    await harness.actions.confirmDownload();

    expect(harness.api.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.api.startDownload).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      keys: ["manifest.json"],
      prefixes: [],
      destination: "/tmp/downloads",
      destinationKind: "directory",
      conflictPolicy: "rename",
    });
    expect(harness.staleGuards.closeStaleDownloadDialog).toHaveBeenCalledWith(dialog.source);
    expect(
      vi.mocked(harness.staleGuards.closeStaleDownloadDialog).mock.invocationCallOrder[0]!,
    ).toBeLessThan(vi.mocked(harness.api.startDownload).mock.invocationCallOrder[0]!);
    expect(harness.staleGuards.closeDownloadDialog).toHaveBeenCalledWith(dialog);
  });

  it("suppresses selected-destination downloads when the dialog source is stale", async () => {
    const dialog = downloadDialog({ destination: "/tmp/downloads" });
    const closeStaleDownloadDialog = vi.fn<() => boolean>(() => true);
    const harness = createHarness({
      dialog,
      staleGuards: { closeStaleDownloadDialog },
    });

    await harness.actions.confirmDownload();

    expect(closeStaleDownloadDialog).toHaveBeenCalledWith(dialog.source);
    expect(harness.api.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.api.chooseSavePath).not.toHaveBeenCalled();
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.applyDownloadPreferencesSnapshot).not.toHaveBeenCalled();
    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });
});
