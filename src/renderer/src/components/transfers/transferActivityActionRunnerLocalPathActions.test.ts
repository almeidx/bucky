import { describe, expect, it, vi } from "vitest";
import type { TransferActivityClipboard } from "./transferActivityActionRunner.js";
import {
  createTransferActivityActionHarness,
  flushTransferActivityActions,
  objectPage,
} from "./transferActivityActionRunnerTestHelpers.js";

describe("transferActivityActionRunner local path actions", () => {
  it("dispatches local path copy, open, and reveal actions", async () => {
    const harness = createTransferActivityActionHarness();

    harness.actions.onCopyPath("/tmp/downloads/manifest.json");
    harness.actions.onOpen("/tmp/downloads/manifest.json");
    harness.actions.onReveal("/tmp/downloads/manifest.json");
    await flushTransferActivityActions();

    expect(harness.clipboard.writeText).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.api.openPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.api.revealPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.page).toEqual(objectPage());
  });

  it("records local path action failures on the current object page", async () => {
    const harness = createTransferActivityActionHarness({
      clipboard: {
        writeText: vi.fn<TransferActivityClipboard["writeText"]>(async () => {
          throw new Error("Clipboard denied.");
        }),
      },
    });

    harness.actions.onCopyPath("/tmp/downloads/manifest.json");
    await flushTransferActivityActions();

    expect(harness.page).toEqual({
      ...objectPage(),
      status: "Copy local path failed: Clipboard denied.",
    });
  });
});
