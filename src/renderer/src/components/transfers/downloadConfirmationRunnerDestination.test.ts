import { describe, expect, it, vi } from "vitest";
import {
  createHarness,
  downloadDialog,
  objectPage,
  snapshotWithConfig,
  type ChooseDirectory,
} from "./downloadConfirmationRunnerTestHelpers.js";

describe("downloadConfirmationRunner destination", () => {
  it("chooses a directory destination when no destination is selected", async () => {
    const dialog = downloadDialog();
    const harness = createHarness({
      dialog,
      snapshot: snapshotWithConfig({ defaultDownloadDirectory: "/tmp/default-downloads" }),
    });

    await harness.actions.confirmDownload();

    expect(harness.api.chooseDirectory).toHaveBeenCalledWith("/tmp/default-downloads");
    expect(harness.api.startDownload).toHaveBeenCalledWith(
      expect.objectContaining({ destination: "/tmp/picked-directory" }),
    );
    expect(harness.staleGuards.closeStaleDownloadDialog).toHaveBeenNthCalledWith(1, dialog.source);
    expect(harness.staleGuards.closeStaleDownloadDialog).toHaveBeenNthCalledWith(2, dialog.source);
    expect(harness.staleGuards.closeDownloadDialog).toHaveBeenCalledWith(dialog);
  });

  it("chooses a file destination for file downloads", async () => {
    const dialog = downloadDialog({ destinationKind: "file" });
    const harness = createHarness({
      dialog,
      snapshot: snapshotWithConfig({ defaultDownloadDirectory: "/tmp/default-downloads/" }),
    });

    await harness.actions.confirmDownload();

    expect(harness.api.chooseSavePath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(harness.api.startDownload).toHaveBeenCalledWith(
      expect.objectContaining({
        destination: "/tmp/manifest-copy.json",
        destinationKind: "file",
      }),
    );
    expect(harness.staleGuards.closeStaleDownloadDialog).toHaveBeenNthCalledWith(1, dialog.source);
    expect(harness.staleGuards.closeStaleDownloadDialog).toHaveBeenNthCalledWith(2, dialog.source);
    expect(harness.staleGuards.closeDownloadDialog).toHaveBeenCalledWith(dialog);
  });

  it("does not start downloads when the destination picker is canceled", async () => {
    const harness = createHarness({
      api: {
        chooseDirectory: vi.fn<ChooseDirectory>(async () => undefined),
      },
    });

    await harness.actions.confirmDownload();

    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });

  it("suppresses start after destination selection makes the dialog stale", async () => {
    const dialog = downloadDialog();
    const closeStaleDownloadDialog = vi
      .fn<() => boolean>()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const harness = createHarness({
      dialog,
      staleGuards: { closeStaleDownloadDialog },
    });

    await harness.actions.confirmDownload();

    expect(closeStaleDownloadDialog).toHaveBeenNthCalledWith(1, dialog.source);
    expect(closeStaleDownloadDialog).toHaveBeenNthCalledWith(2, dialog.source);
    expect(harness.api.chooseDirectory).toHaveBeenCalledOnce();
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });

  it("suppresses picker failure status after destination selection becomes stale", async () => {
    const dialog = downloadDialog();
    const closeStaleDownloadDialog = vi
      .fn<() => boolean>()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const harness = createHarness({
      api: {
        chooseDirectory: vi.fn<ChooseDirectory>(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
      dialog,
      staleGuards: { closeStaleDownloadDialog },
    });

    await harness.actions.confirmDownload();

    expect(closeStaleDownloadDialog).toHaveBeenNthCalledWith(1, dialog.source);
    expect(closeStaleDownloadDialog).toHaveBeenNthCalledWith(2, dialog.source);
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });

  it("records destination picker failures on the current object page", async () => {
    const previousPage = {
      ...objectPage(),
      continuationToken: "next",
      isTruncated: true,
      loading: true,
      status: "Loading downloads.",
      fullyLoaded: false,
    };
    const harness = createHarness({
      api: {
        chooseDirectory: vi.fn<ChooseDirectory>(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
      page: previousPage,
    });

    await harness.actions.confirmDownload();

    expect(harness.page).toEqual({
      ...previousPage,
      status: "Download destination selection failed: Portal picker unavailable.",
    });
    expect(harness.api.startDownload).not.toHaveBeenCalled();
  });
});
