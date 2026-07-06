import { rm } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { TabId } from "../../shared/types.js";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";

describe("StateStore inputs", () => {
  it("normalizes update-tab and layout inputs while preserving runtime loaded state", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      await store.load();

      const updated = await store.updateTab({
        id: "tab_boundary" as TabId,
        connectionId: 42,
        bucket: 42,
        prefix: 42,
        filterText: null,
        selectedKeys: ["logs/a.txt", 7, "logs/a.txt", ""],
        selectedRowIds: ["object:logs/a.txt", 7, "object:logs/a.txt", ""],
        sort: { column: "name", direction: "asc", complete: "yes" },
        loaded: true,
        historyBack: [
          { connectionId: "conn_1", bucket: "bucket", prefix: "" },
          { connectionId: "conn_1", bucket: 99, prefix: "logs/" },
          { connectionId: 99, bucket: "bucket", prefix: "lost-connection/" },
          { connectionId: " ", bucket: " ", prefix: "blank/" },
        ],
        historyForward: "bad",
      } as unknown as Parameters<StateStore["updateTab"]>[0]);

      expect(updated.activeTabId).toBe("tab_boundary");
      expect(updated.tabs[1]).toEqual(
        expect.objectContaining({
          id: "tab_boundary",
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          filterText: "",
          sort: { column: "name", direction: "asc", complete: false },
          selectedKeys: ["logs/a.txt"],
          selectedRowIds: ["object:logs/a.txt"],
          loaded: true,
          historyBack: [{ connectionId: "conn_1", bucket: "bucket", prefix: "" }],
          historyForward: [],
        }),
      );

      const relaidOut = await store.setLayout({
        inspectorOpen: "bad",
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      } as unknown as Parameters<StateStore["setLayout"]>[0]);

      expect(relaidOut.layout).toEqual({
        inspectorOpen: true,
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails closed when update-tab receives a malformed loaded state", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      await store.load();

      const updated = await store.updateTab({
        id: "tab_loaded_boundary" as TabId,
        prefix: "",
        filterText: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: "true",
      } as unknown as Parameters<StateStore["updateTab"]>[0]);

      expect(updated.tabs[1]).toEqual(
        expect.objectContaining({
          id: "tab_loaded_boundary",
          loaded: false,
        }),
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
