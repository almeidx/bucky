import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";
import type { TabId } from "../../shared/types.js";

describe("StateStore restored state normalization", () => {
  it("normalizes old or partial state files", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          tabs: [{ id: "tab_old" as TabId, bucket: "bucket", prefix: "tmp/", loaded: true }],
          layout: { diagnosticsOpen: true },
        }),
      );
      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.schemaVersion).toBe(1);
      expect(state.activeTabId).toBe("tab_old");
      expect(state.tabs[0]?.loaded).toBe(false);
      expect(state.tabs[0]?.historyBack).toEqual([]);
      expect(state.tabs[0]?.historyForward).toEqual([]);
      expect(state.layout.inspectorOpen).toBe(true);
      expect(state.layout.diagnosticsOpen).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("normalizes malformed restored shells and drops transient fields", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_dirty",
          dialog: { kind: "download" },
          preview: { key: "logs/raw.txt" },
          activeTransfers: [{ id: "transfer_active" }],
          tabs: [
            {
              id: "tab_dirty",
              connectionId: 42,
              bucket: 42,
              prefix: 42,
              filterText: null,
              selectedKeys: ["logs/a.txt", 7, "logs/a.txt", ""],
              selectedRowIds: ["object:logs/a.txt", 7, "object:logs/a.txt", ""],
              sort: { column: "size", direction: "desc", complete: "true" },
              loaded: true,
              historyBack: [
                null,
                ["array-shaped-history"],
                { connectionId: "conn_1", bucket: "bucket", prefix: "" },
                { connectionId: "conn_1", bucket: 99, prefix: "logs/" },
                { connectionId: 99, bucket: "bucket", prefix: 12 },
                { connectionId: " ", bucket: " ", prefix: "blank/" },
              ],
              historyForward: "bad",
            },
          ],
          layout: {
            inspectorOpen: "yes",
            transferDrawerOpen: false,
            diagnosticsOpen: true,
          },
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect("dialog" in state).toBe(false);
      expect("preview" in state).toBe(false);
      expect("activeTransfers" in state).toBe(false);
      expect(state.activeTabId).toBe("tab_dirty");
      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          id: "tab_dirty",
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          filterText: "",
          sort: { column: "size", direction: "desc", complete: false },
          selectedKeys: ["logs/a.txt"],
          selectedRowIds: ["object:logs/a.txt"],
          loaded: false,
          historyForward: [],
        }),
      );
      expect(state.tabs[0]?.historyBack).toEqual([
        { connectionId: "conn_1", bucket: "bucket", prefix: "" },
      ]);
      expect(state.layout).toEqual({
        inspectorOpen: true,
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("normalizes restored internal ids without trimming literal key state", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: " tab_spaced ",
          tabs: [
            {
              id: " tab_spaced ",
              connectionId: " conn_1 ",
              bucket: " bucket ",
              prefix: " logs/ ",
              selectedKeys: ["  report.txt  ", " "],
              selectedRowIds: ["object:  report.txt  ", "row: "],
              loaded: true,
              historyBack: [{ connectionId: " conn_back ", bucket: " archive ", prefix: " old/ " }],
            },
            {
              id: " ",
              connectionId: " ",
              bucket: " ",
              prefix: "blank-id/",
              loaded: true,
            },
          ],
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.activeTabId).toBe("tab_spaced");
      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          id: "tab_spaced",
          connectionId: "conn_1",
          bucket: "bucket",
          prefix: " logs/ ",
          selectedKeys: ["  report.txt  ", " "],
          selectedRowIds: ["object:  report.txt  ", "row: "],
          loaded: false,
          historyBack: [{ connectionId: "conn_back", bucket: "archive", prefix: " old/ " }],
        }),
      );
      expect(state.tabs[1]).toEqual(
        expect.objectContaining({
          connectionId: undefined,
          bucket: undefined,
          prefix: "blank-id/",
          loaded: false,
        }),
      );
      expect(state.tabs[1]?.id).toEqual(expect.any(String));
      expect(state.tabs[1]?.id).not.toBe(" ");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
