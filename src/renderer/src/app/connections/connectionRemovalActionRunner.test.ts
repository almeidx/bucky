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
  source,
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
    expect(harness.page.status).toBe(
      "Connection removed, but the next connection did not open: Fallback selection failed.",
    );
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
      error: "Secret deletion failed.",
    });
    expect(harness.appliedConfigSnapshots).toEqual([]);
    expect(harness.page.status).toBe("Ready.");
  });

  it("rejects a removal when the saved connection changed after confirmation opened", async () => {
    const changedConnection = {
      ...connection(),
      updatedAt: "2026-06-22T00:01:00.000Z",
    };
    const harness = createHarness({ snapshot: rendererSnapshot([changedConnection]) });

    await harness.actions.confirmRemoveConnection();

    expect(harness.api.removeConnection).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Connection changed. Open connection settings again to continue.",
    );
  });

  it("clears an inline failure while retrying", async () => {
    const removal = testDeferred<ReturnType<typeof rendererSnapshot>>();
    const dialog = { ...removalDialog(), error: "Secret deletion failed." };
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(() => removal.promise) },
      dialog,
    });

    const pending = harness.actions.confirmRemoveConnection();

    expect(harness.dialog).toEqual({ ...dialog, error: undefined });
    removal.resolve(rendererSnapshot([]));
    await pending;
  });

  it("does not write a late removal failure into a newer confirmation", async () => {
    const removal = testDeferred<ReturnType<typeof rendererSnapshot>>();
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(() => removal.promise) },
    });
    const nextDialog = removalDialog(
      connection(fallbackConnectionId),
      { ...source, connectionId: fallbackConnectionId },
      "removal-confirmation-2",
    );

    const pending = harness.actions.confirmRemoveConnection();
    harness.setDialog(nextDialog);
    removal.reject(new Error("Late secret deletion failure."));
    await pending;

    expect(harness.dialog).toEqual(nextDialog);
    expect(harness.page.status).toBe("Ready.");
  });

  it("does not close a newer confirmation when an earlier removal succeeds late", async () => {
    const removal = testDeferred<ReturnType<typeof rendererSnapshot>>();
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(() => removal.promise) },
    });
    const nextDialog = removalDialog(
      connection(fallbackConnectionId),
      { ...source, connectionId: fallbackConnectionId },
      "removal-confirmation-2",
    );

    const pending = harness.actions.confirmRemoveConnection();
    harness.setDialog(nextDialog);
    removal.resolve(rendererSnapshot([connection(fallbackConnectionId)]));
    await pending;

    expect(harness.dialog).toEqual(nextDialog);
  });
});

function testDeferred<T>(): {
  promise: Promise<T>;
  reject(reason?: unknown): void;
  resolve(value: T): void;
} {
  let reject!: (reason?: unknown) => void;
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}
