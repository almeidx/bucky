import { describe, expect, it, vi } from "vitest";
import { handleTransferLocalAction } from "./transferListItemActions.js";
import type { TransferDrawerTransferActions } from "./transferDrawerTypes.js";

describe("transferListItemActions", () => {
  it("routes transfer local actions to their handlers", () => {
    const actions = localActions();

    handleTransferLocalAction("copy", "/tmp/downloads/manifest.json", actions);
    handleTransferLocalAction("open", "/tmp/downloads/manifest.json", actions);
    handleTransferLocalAction("reveal", "/tmp/downloads/manifest.json", actions);

    expect(actions.onCopyPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(actions.onOpen).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(actions.onReveal).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
  });
});

function localActions(): Pick<TransferDrawerTransferActions, "onCopyPath" | "onOpen" | "onReveal"> {
  return {
    onCopyPath: vi.fn<(path: string) => void>(),
    onOpen: vi.fn<(path: string) => void>(),
    onReveal: vi.fn<(path: string) => void>(),
  };
}
