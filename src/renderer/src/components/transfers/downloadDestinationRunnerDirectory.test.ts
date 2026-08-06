import { describe, expect, it, vi } from "vitest";
import {
  createHarness,
  downloadDialog,
  objectPage,
  snapshotWithDefault,
  source,
  type ChooseDirectory,
} from "./downloadDestinationRunnerTestHelpers.js";

describe("downloadDestinationRunner directory picker", () => {
  it("chooses a directory destination with the stored default", async () => {
    const harness = createHarness({
      snapshot: snapshotWithDefault("/tmp/default-downloads"),
    });

    await harness.actions.chooseDownloadDestination();

    expect(harness.chooseDirectory).toHaveBeenCalledWith("/tmp/default-downloads");
    expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
    expect(harness.dialog).toEqual({
      ...downloadDialog(),
      destination: "/tmp/picked-directory",
      destinationKind: "directory",
    });
  });

  it("leaves the dialog unchanged when directory selection is canceled", async () => {
    const dialog = downloadDialog({ destination: "/tmp/current" });
    const harness = createHarness({
      chooseDirectory: vi.fn<ChooseDirectory>(async () => undefined),
      dialog,
    });

    await harness.actions.chooseDownloadDestination();

    expect(harness.chooseDirectory).toHaveBeenCalledWith("/tmp/current");
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual(dialog);
    expect(harness.page).toEqual(objectPage());
  });

  it("suppresses directory picker results after stale target changes", async () => {
    const harness = createHarness({
      closeStaleDownloadDialog: () => true,
    });

    await harness.actions.chooseDownloadDestination();

    expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
    expect(harness.dialog).toEqual(downloadDialog());
    expect(harness.page).toEqual(objectPage());
  });

  it("records directory picker failures on the current object page", async () => {
    const harness = createHarness({
      chooseDirectory: vi.fn<ChooseDirectory>(async () => {
        throw new Error("Portal picker unavailable.");
      }),
    });

    await harness.actions.chooseDownloadDestination();

    expect(harness.dialog).toEqual(
      downloadDialog({
        error: "Download destination selection failed: Portal picker unavailable.",
      }),
    );
    expect(harness.page.status).toBe(
      "Download destination selection failed: Portal picker unavailable.",
    );
  });
});
