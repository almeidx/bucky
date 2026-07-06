import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import type { TabId } from "../../shared/types.js";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";

describe("StateStore restored tab fallback", () => {
  it("falls back to the first restored tab when the saved active tab is missing", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_missing" as TabId,
          tabs: [
            {
              id: "tab_kept" as TabId,
              bucket: "bucket",
              prefix: "logs/",
              filterText: "error",
              selectedKeys: ["logs/error.txt"],
              loaded: true,
            },
          ],
        }),
      );
      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.activeTabId).toBe("tab_kept");
      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          id: "tab_kept",
          bucket: "bucket",
          prefix: "logs/",
          filterText: "error",
          selectedKeys: ["logs/error.txt"],
          loaded: false,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("deduplicates restored tab ids while preserving the first active shell", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_duplicate" as TabId,
          tabs: [
            {
              id: "tab_duplicate" as TabId,
              bucket: "primary",
              prefix: "current/",
              loaded: true,
            },
            {
              id: "tab_duplicate" as TabId,
              bucket: "secondary",
              prefix: "archive/",
              loaded: true,
            },
          ],
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.activeTabId).toBe("tab_duplicate");
      expect(state.tabs).toHaveLength(2);
      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          id: "tab_duplicate",
          bucket: "primary",
          prefix: "current/",
          loaded: false,
        }),
      );
      expect(state.tabs[1]).toEqual(
        expect.objectContaining({
          bucket: "secondary",
          prefix: "archive/",
          loaded: false,
        }),
      );
      expect(state.tabs[1]?.id).not.toBe("tab_duplicate");
      expect(new Set(state.tabs.map((tab) => tab.id)).size).toBe(2);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("retries generated tab ids when deduplicating restored collisions", async () => {
    const duplicateUuid =
      "00000000-0000-4000-8000-000000000001" satisfies `${string}-${string}-${string}-${string}-${string}`;
    const generatedUuid =
      "00000000-0000-4000-8000-000000000002" satisfies `${string}-${string}-${string}-${string}-${string}`;
    const duplicateTabId = duplicateUuid as TabId;
    const generatedTabId = generatedUuid as TabId;
    const randomUUID = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(duplicateUuid)
      .mockReturnValueOnce(duplicateUuid)
      .mockReturnValueOnce(duplicateUuid)
      .mockReturnValueOnce(generatedUuid);
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: duplicateTabId,
          tabs: [
            {
              id: duplicateTabId,
              bucket: "primary",
              prefix: "current/",
              loaded: true,
            },
            {
              id: duplicateTabId,
              bucket: "secondary",
              prefix: "archive/",
              loaded: true,
            },
          ],
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.activeTabId).toBe(duplicateTabId);
      expect(state.tabs.map((tab) => tab.id)).toEqual([duplicateTabId, generatedTabId]);
      expect(state.tabs[1]).toEqual(
        expect.objectContaining({
          bucket: "secondary",
          prefix: "archive/",
          loaded: false,
        }),
      );
      expect(randomUUID).toHaveBeenCalledTimes(4);
    } finally {
      randomUUID.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });
});
