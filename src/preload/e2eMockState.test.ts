import { describe, expect, it, vi } from "vitest";
import { createE2eMockApi } from "./e2eMock.js";
import type { TabId, TransferItem } from "../shared/types.js";

describe("E2E preload mock state", () => {
  it("updates mock preferences, platform paths, tabs, layout, and listeners", async () => {
    const api = createE2eMockApi();
    const snapshot = await api.snapshot();
    const activeTab = snapshot.state.tabs[0];
    const transferCallback = vi.fn<(items: TransferItem[]) => void>();
    const snapshotCallback = vi.fn<(next: typeof snapshot) => void>();

    if (!activeTab) {
      throw new Error("E2E mock should include a default tab.");
    }

    expect(await api.setDownloadPreferences("/tmp/bucky-e2e-downloads", true)).toMatchObject({
      config: {
        defaultDownloadDirectory: "/tmp/bucky-e2e-downloads",
        alwaysAskDownloadDirectory: true,
      },
    });
    expect(await api.setRowSoftCeiling(500_000)).toMatchObject({
      config: { rowSoftCeiling: 500_000 },
    });
    expect(await api.setVerboseLogging(true)).toMatchObject({
      config: { verboseLogging: true },
    });
    expect(await api.chooseDirectory("/tmp")).toBe("/tmp/bucky-e2e-downloads");
    expect(await api.chooseSavePath("/tmp/manifest.json")).toBe(
      "/tmp/bucky-e2e-downloads/manifest.json",
    );
    expect(await api.chooseUploadPaths()).toEqual([
      { path: "/tmp/bucky-e2e-uploads/manifest.json", kind: "file" },
      { path: "/tmp/bucky-e2e-uploads/site", kind: "directory" },
    ]);
    const droppedFolder = new File([], "dropped-folder");
    const droppedFolderItem = {
      kind: "file",
      getAsFile: () => droppedFolder,
    } as unknown as DataTransferItem;
    const emptyFolderItem = {
      kind: "file",
      getAsFile: () => null,
    } as unknown as DataTransferItem;
    const textItem = {
      kind: "string",
      getAsFile: () => new File(["ignored"], "ignored.txt"),
    } as unknown as DataTransferItem;
    await expect(
      api.droppedFilePaths(
        [new File(["x"], "dropped.txt")],
        [droppedFolderItem, emptyFolderItem, textItem],
      ),
    ).resolves.toEqual([
      { path: "dropped.txt", kind: "file" },
      { path: "dropped-folder", kind: "file" },
    ]);
    expect(await api.localPathExists("/tmp/manifest.json")).toBe(false);
    await expect(api.revealPath("/tmp/manifest.json")).resolves.toBeUndefined();
    await expect(api.openPath("/tmp/manifest.json")).resolves.toBeUndefined();

    const extraTab = { ...activeTab, id: "tab_extra" as TabId, prefix: "logs/" };
    expect(await api.updateTab(extraTab)).toMatchObject({
      activeTabId: extraTab.id,
    });
    expect(await api.updateTab({ ...extraTab, prefix: "configs/" })).toMatchObject({
      activeTabId: extraTab.id,
    });
    expect(await api.closeTab(extraTab.id)).toMatchObject({
      activeTabId: activeTab.id,
    });
    const finalCloseState = await api.closeTab(activeTab.id);
    expect(finalCloseState.activeTabId).toBe(finalCloseState.tabs[0]?.id);
    expect(finalCloseState.activeTabId).not.toBe(activeTab.id);
    expect(finalCloseState.tabs[0]).toMatchObject({ prefix: "" });
    expect(finalCloseState.tabs[0]).not.toHaveProperty("bucket");
    expect(
      await api.setLayout({
        inspectorOpen: false,
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      }),
    ).toMatchObject({
      layout: {
        inspectorOpen: false,
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      },
    });

    const unsubscribeTransfers = api.onTransfersChanged(transferCallback);
    unsubscribeTransfers();
    expect(transferCallback).toHaveBeenCalledWith([]);

    const unsubscribeSnapshot = api.onSnapshotChanged(snapshotCallback);
    const unsubscribeNativeMenu = api.onNativeMenuCommand(vi.fn());
    await api.setVerboseLogging(false);
    await api.setLayout({
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
    });
    unsubscribeSnapshot();
    unsubscribeNativeMenu();
    await api.setRowSoftCeiling(750_000);

    expect(snapshotCallback).toHaveBeenCalledTimes(2);
    expect(snapshotCallback).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ config: expect.objectContaining({ verboseLogging: false }) }),
    );
    expect(snapshotCallback).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        state: expect.objectContaining({
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
        }),
      }),
    );
  });

  it("keeps the active tab when closing a different tab", async () => {
    const api = createE2eMockApi();
    const snapshot = await api.snapshot();
    const initialTab = snapshot.state.tabs[0];

    if (!initialTab) {
      throw new Error("E2E mock should include a default tab.");
    }

    const activeTab = {
      ...initialTab,
      id: "tab_secondary" as TabId,
      prefix: "configs/",
    };
    await api.updateTab(activeTab);

    const state = await api.closeTab(initialTab.id);

    expect(state.activeTabId).toBe(activeTab.id);
    expect(state.tabs).toEqual([activeTab]);
    await expect(api.snapshot()).resolves.toMatchObject({
      state: {
        activeTabId: activeTab.id,
        tabs: [activeTab],
      },
    });
  });
});
