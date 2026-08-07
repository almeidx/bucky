import { mkdir, readFile, rm } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";
import type { TabId } from "../../shared/types.js";

describe("StateStore close-tab persistence", () => {
  it("keeps at least one tab when closing the active tab", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const state = await store.closeTab(initial.tabs[0]!.id);

      expect(state.tabs).toHaveLength(1);
      expect(state.activeTabId).toBe(state.tabs[0]?.id);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("normalizes close-tab ids before mutating state", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const primaryTabId = initial.tabs[0]!.id;
      await store.updateTab({
        ...initial.tabs[0]!,
        prefix: "",
      });
      await store.updateTab({
        id: "tab_secondary" as TabId,
        prefix: "logs/",
        filterText: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [],
        historyForward: [],
      });

      const state = await store.closeTab(" tab_secondary " as TabId);

      expect(state.activeTabId).toBe(primaryTabId);
      expect(state.tabs.map((tab) => tab.id)).toEqual([primaryTabId]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps the active tab stable when closing an inactive tab", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const primaryTabId = initial.tabs[0]!.id;
      await store.updateTab({
        id: "tab_secondary" as TabId,
        prefix: "logs/",
        filterText: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [],
        historyForward: [],
      });

      const state = await store.closeTab(primaryTabId);

      expect(state.activeTabId).toBe("tab_secondary");
      expect(state.tabs.map((tab) => tab.id)).toEqual(["tab_secondary"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("selects the adjacent successor when closing an active middle tab", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const first = initial.tabs[0]!;
      const second = { ...first, id: "tab_second" as TabId, prefix: "second/" };
      const third = { ...first, id: "tab_third" as TabId, prefix: "third/" };
      await store.updateTab(second);
      await store.updateTab(third);
      await store.updateTab(second);

      const state = await store.closeTab(second.id);

      expect(state.activeTabId).toBe(third.id);
      expect(state.tabs.map((tab) => tab.id)).toEqual([first.id, third.id]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rolls back the in-memory close when persistence fails", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      await mkdir(`${paths.stateFile}.tmp`);

      await expect(store.closeTab(initial.tabs[0]!.id)).rejects.toMatchObject({ code: "EISDIR" });

      expect(store.snapshot).toEqual(initial);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("preserves a concurrent tab update when close persistence fails", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const closeWriteStarted = Promise.withResolvers<void>();
      const failCloseWrite = Promise.withResolvers<void>();
      vi.spyOn(store as unknown as { writeState(payload: string): Promise<void> }, "writeState")
        .mockImplementationOnce(async () => {
          closeWriteStarted.resolve();
          await failCloseWrite.promise;
          throw new Error("close persistence failed");
        })
        .mockResolvedValueOnce();

      const closePromise = store.closeTab(initial.tabs[0]!.id);
      await closeWriteStarted.promise;
      const concurrentTab = {
        ...initial.tabs[0]!,
        id: "tab_concurrent" as TabId,
        prefix: "concurrent/",
      };
      const updatePromise = store.updateTab(concurrentTab);
      failCloseWrite.resolve();

      await expect(closePromise).rejects.toThrow("close persistence failed");
      const updated = await updatePromise;

      expect(updated.activeTabId).toBe(concurrentTab.id);
      expect(updated.tabs).toContainEqual(concurrentTab);
      expect(store.snapshot).toEqual(updated);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores blank close-tab ids without rewriting state", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const rawBefore = await readFile(paths.stateFile, "utf8");

      const state = await store.closeTab(" " as TabId);
      const rawAfter = await readFile(paths.stateFile, "utf8");

      expect(state).toEqual(initial);
      expect(rawAfter).toBe(rawBefore);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores unknown close-tab ids without rewriting state", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      const rawBefore = await readFile(paths.stateFile, "utf8");

      const state = await store.closeTab("tab_missing" as TabId);
      const rawAfter = await readFile(paths.stateFile, "utf8");

      expect(state).toEqual(initial);
      expect(rawAfter).toBe(rawBefore);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
