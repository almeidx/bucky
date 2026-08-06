import { describe, expect, it, vi } from "vitest";
import {
  createHarness,
  downloadDialog,
  objectPage,
  snapshotWithDefault,
  source,
  type ChooseSavePath,
} from "./downloadDestinationRunnerTestHelpers.js";

describe("downloadDestinationRunner file picker", () => {
  it("chooses a file destination for single-object downloads", async () => {
    const harness = createHarness({
      snapshot: snapshotWithDefault("/tmp/default-downloads"),
    });

    await harness.actions.chooseDownloadFileDestination();

    expect(harness.chooseSavePath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
    expect(harness.dialog).toEqual({
      ...downloadDialog(),
      destination: "/tmp/manifest-copy.json",
      destinationKind: "file",
      rememberDefault: false,
    });
  });

  it("records file picker failures on the current object page", async () => {
    const harness = createHarness({
      chooseSavePath: vi.fn<ChooseSavePath>(async () => {
        throw new Error("Save picker unavailable.");
      }),
    });

    await harness.actions.chooseDownloadFileDestination();

    expect(harness.dialog).toEqual(
      downloadDialog({
        error: "Download destination selection failed: Save picker unavailable.",
      }),
    );
    expect(harness.page.status).toBe(
      "Download destination selection failed: Save picker unavailable.",
    );
  });

  it("leaves the dialog unchanged when file selection is canceled", async () => {
    const dialog = downloadDialog({
      destination: "/tmp/current-manifest.json",
      destinationKind: "file",
    });
    const harness = createHarness({
      chooseSavePath: vi.fn<ChooseSavePath>(async () => undefined),
      dialog,
    });

    await harness.actions.chooseDownloadFileDestination();

    expect(harness.chooseSavePath).toHaveBeenCalledWith("/tmp/current-manifest.json");
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual(dialog);
    expect(harness.page).toEqual(objectPage());
  });

  it("suppresses file picker failures after stale target changes", async () => {
    const harness = createHarness({
      chooseSavePath: vi.fn<ChooseSavePath>(async () => {
        throw new Error("Portal picker unavailable.");
      }),
      closeStaleDownloadDialog: () => true,
    });

    await harness.actions.chooseDownloadFileDestination();

    expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
    expect(harness.dialog).toEqual(downloadDialog());
    expect(harness.page).toEqual(objectPage());
  });

  it("suppresses file picker results after stale target changes", async () => {
    const harness = createHarness({
      closeStaleDownloadDialog: () => true,
    });

    await harness.actions.chooseDownloadFileDestination();

    expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual(downloadDialog());
    expect(harness.page).toEqual(objectPage());
  });
});
