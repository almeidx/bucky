import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { TabId } from "../../shared/types.js";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";

describe("StateStore restored malformed tab entries", () => {
  it("drops non-object restored tab entries before active-tab fallback", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_malformed" as TabId,
          tabs: [
            "tab_malformed",
            null,
            ["tab_array"],
            {
              id: "tab_valid" as TabId,
              bucket: "bucket",
              prefix: "kept/",
              loaded: true,
            },
          ],
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.tabs).toHaveLength(1);
      expect(state.activeTabId).toBe("tab_valid");
      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          id: "tab_valid",
          bucket: "bucket",
          prefix: "kept/",
          loaded: false,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("falls back to default state when restored tab entries are all malformed", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_missing" as TabId,
          tabs: ["bad", null, 42],
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.tabs).toHaveLength(1);
      expect(state.activeTabId).toBe(state.tabs[0]?.id);
      expect(state.tabs[0]?.bucket).toBeUndefined();
      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          prefix: "",
          filterText: "",
          loaded: false,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("falls back to default state when restored tabs are not an array", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_missing" as TabId,
          tabs: { id: "tab_object", bucket: "bucket" },
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.tabs).toHaveLength(1);
      expect(state.activeTabId).toBe(state.tabs[0]?.id);
      expect(state.tabs[0]?.bucket).toBeUndefined();
      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          prefix: "",
          filterText: "",
          loaded: false,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
