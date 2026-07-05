import { describe, expect, it } from "vitest";
import { createHarness, downloadDialog } from "./downloadDestinationRunnerTestHelpers.js";

describe("downloadDestinationRunner guards", () => {
  it("does not open pickers when the active dialog is not a download", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.chooseDownloadDestination();
    await harness.actions.chooseDownloadFileDestination();

    expect(harness.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.chooseSavePath).not.toHaveBeenCalled();
    expect(harness.closeStaleDownloadDialog).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("does not choose a file destination for prefixes or multi-key selections", async () => {
    const prefixHarness = createHarness({ dialog: downloadDialog({ prefixes: ["configs/"] }) });
    const multiKeyHarness = createHarness({
      dialog: downloadDialog({ keys: ["manifest.json", "extra.json"] }),
    });

    await prefixHarness.actions.chooseDownloadFileDestination();
    await multiKeyHarness.actions.chooseDownloadFileDestination();

    expect(prefixHarness.chooseSavePath).not.toHaveBeenCalled();
    expect(prefixHarness.closeStaleDownloadDialog).not.toHaveBeenCalled();
    expect(prefixHarness.setDialog).not.toHaveBeenCalled();
    expect(prefixHarness.setObjectPage).not.toHaveBeenCalled();
    expect(multiKeyHarness.chooseSavePath).not.toHaveBeenCalled();
    expect(multiKeyHarness.closeStaleDownloadDialog).not.toHaveBeenCalled();
    expect(multiKeyHarness.setDialog).not.toHaveBeenCalled();
    expect(multiKeyHarness.setObjectPage).not.toHaveBeenCalled();
  });
});
