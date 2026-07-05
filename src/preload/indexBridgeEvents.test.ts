/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  electronMock,
  emitPreloadEvent,
  loadPreloadApi,
  nextTick,
  resetPreloadTestHarness,
  restorePreloadTestEnvironment,
} from "./indexTestHarness.js";

describe("preload bridge events", () => {
  beforeEach(() => {
    resetPreloadTestHarness();
  });

  afterEach(() => {
    restorePreloadTestEnvironment();
  });

  it("forwards main-process events and unsubscribes renderer listeners", async () => {
    const api = await loadPreloadApi();
    const transferPayload = [{ id: "transfer-1" }];
    const reportPayload = [{ id: "operation-1" }];
    const transferCallback = vi.fn();
    const reportCallback = vi.fn();
    const menuCallback = vi.fn();

    const unsubscribeTransfers = api.onTransfersChanged(transferCallback);
    const unsubscribeReports = api.onReportsChanged(reportCallback);
    const unsubscribeMenu = api.onNativeMenuCommand(menuCallback);

    await emitPreloadEvent("transfers:changed", transferPayload);
    await emitPreloadEvent("reports:changed", reportPayload);
    await emitPreloadEvent("menu:command", "refresh");
    unsubscribeTransfers();
    unsubscribeReports();
    unsubscribeMenu();
    await emitPreloadEvent("transfers:changed", [{ id: "transfer-2" }]);
    await emitPreloadEvent("reports:changed", [{ id: "operation-2" }]);
    await emitPreloadEvent("menu:command", "new-tab");

    expect(transferCallback).toHaveBeenCalledOnce();
    expect(transferCallback).toHaveBeenCalledWith(transferPayload);
    expect(reportCallback).toHaveBeenCalledOnce();
    expect(reportCallback).toHaveBeenCalledWith(reportPayload);
    expect(menuCallback).toHaveBeenCalledOnce();
    expect(menuCallback).toHaveBeenCalledWith("refresh");
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "transfers:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "reports:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("menu:command", expect.any(Function));
  });

  it("refreshes snapshots for config, state, and diagnostics events", async () => {
    const api = await loadPreloadApi();
    const snapshot = { state: { tabs: [] } };
    electronMock.ipcRenderer.invoke.mockResolvedValue(snapshot);
    const callback = vi.fn();

    const unsubscribe = api.onSnapshotChanged(callback);

    await emitPreloadEvent("config:changed", {});
    await emitPreloadEvent("state:changed", {});
    await emitPreloadEvent("diagnostics:changed", {});
    unsubscribe();

    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledTimes(3);
    expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("snapshot");
    expect(callback).toHaveBeenCalledTimes(3);
    expect(callback).toHaveBeenCalledWith(snapshot);
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "config:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "state:changed",
      expect.any(Function),
    );
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "diagnostics:changed",
      expect.any(Function),
    );
  });

  it("contains failed snapshot refreshes from main-process events", async () => {
    const api = await loadPreloadApi();
    const callback = vi.fn();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    electronMock.ipcRenderer.invoke.mockRejectedValueOnce(new Error("snapshot unavailable"));
    process.on("unhandledRejection", onUnhandled);
    try {
      api.onSnapshotChanged(callback);

      await emitPreloadEvent("config:changed", {});
      await nextTick();

      expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("snapshot");
      expect(callback).not.toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not deliver in-flight snapshot refreshes after unsubscribe", async () => {
    const api = await loadPreloadApi();
    const callback = vi.fn();
    const snapshot = { state: { tabs: [] } };
    const snapshotRefresh = deferred<unknown>();
    electronMock.ipcRenderer.invoke.mockReturnValueOnce(snapshotRefresh.promise);

    const unsubscribe = api.onSnapshotChanged(callback);
    await emitPreloadEvent("state:changed", {});
    unsubscribe();
    snapshotRefresh.resolve(snapshot);
    await nextTick();

    expect(callback).not.toHaveBeenCalled();
    expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith(
      "state:changed",
      expect.any(Function),
    );
  });
});
