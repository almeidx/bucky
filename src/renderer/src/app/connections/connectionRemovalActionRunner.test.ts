import { describe, expect, it, vi } from "vitest";
import type { ConnectionRemovalActionRunnerOptions } from "./connectionRemovalActionRunner.js";
import {
  activeTab,
  connection,
  connectionId,
  createHarness,
  fallbackConnectionId,
  rendererSnapshot,
  removalDialog,
  type RemoveConnection,
} from "./connectionRemovalActionRunnerTestHelpers.js";

type SelectConnection = ConnectionRemovalActionRunnerOptions["selectConnection"];

describe("connectionRemovalActionRunner", () => {
  it("ignores non-removal dialogs", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmRemoveConnection();

    expect(harness.api.removeConnection).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("leaves current context when removing an inactive or stale connection", async () => {
    const next = rendererSnapshot([connection(fallbackConnectionId)], activeTab({ prefix: "" }));
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.api.removeConnection).toHaveBeenCalledWith(connectionId);
    expect(harness.appliedConfigSnapshots).toEqual([next]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.selectConnection).not.toHaveBeenCalled();
    expect(harness.updateActiveTab).not.toHaveBeenCalled();
  });

  it("selects fallback connections after removing the active connection", async () => {
    const next = rendererSnapshot([connection(fallbackConnectionId)]);
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.appliedConfigSnapshots).toEqual([next]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.selectConnection).toHaveBeenCalledWith(fallbackConnectionId);
    expect(harness.updateActiveTab).not.toHaveBeenCalled();
  });

  it("records fallback selection failures after closing successful removals", async () => {
    const next = rendererSnapshot([connection(fallbackConnectionId)]);
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
      selectConnection: vi.fn<SelectConnection>(async () => {
        throw new Error("Fallback selection failed.");
      }),
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.appliedConfigSnapshots).toEqual([next]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.selectConnection).toHaveBeenCalledWith(fallbackConnectionId);
    expect(harness.page.status).toBe("Connection removal failed: Fallback selection failed.");
  });

  it("records removal failures without closing the confirmation dialog", async () => {
    const dialog = removalDialog();
    const harness = createHarness({
      api: {
        removeConnection: vi.fn<RemoveConnection>(async () => {
          throw new Error("Secret deletion failed.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Connection removal failed: Secret deletion failed.",
    });
    expect(harness.appliedConfigSnapshots).toEqual([]);
    expect(harness.page.status).toBe("Connection removal failed: Secret deletion failed.");
  });
});
