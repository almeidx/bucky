import { rm, writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";

describe("StateStore restored view state normalization", () => {
  it("preserves valid restored sort, selection, layout, and history shell state", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_valid",
          tabs: [
            {
              id: "tab_valid",
              connectionId: "conn_1",
              bucket: "bucket",
              prefix: "reports/",
              filterText: "error",
              selectedKeys: ["reports/a.txt", "reports/b.txt"],
              sort: { column: "lastModified", direction: "desc", complete: true },
              loaded: true,
              historyBack: [{ connectionId: "conn_1", bucket: "bucket", prefix: "" }],
              historyForward: [{ connectionId: "conn_1", bucket: "bucket", prefix: "archive/" }],
            },
          ],
          layout: {
            inspectorOpen: false,
            transferDrawerOpen: false,
            diagnosticsOpen: true,
          },
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.tabs[0]).toEqual(
        expect.objectContaining({
          id: "tab_valid",
          connectionId: "conn_1",
          bucket: "bucket",
          prefix: "reports/",
          filterText: "error",
          selectedKeys: ["reports/a.txt", "reports/b.txt"],
          sort: { column: "lastModified", direction: "desc", complete: true },
          loaded: false,
          historyBack: [{ connectionId: "conn_1", bucket: "bucket", prefix: "" }],
          historyForward: [{ connectionId: "conn_1", bucket: "bucket", prefix: "archive/" }],
        }),
      );
      expect(state.layout).toEqual({
        inspectorOpen: false,
        transferDrawerOpen: false,
        diagnosticsOpen: true,
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("drops malformed restored sort metadata while preserving literal view text", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          tabs: [
            {
              id: "tab_bad_sort_column",
              bucket: "bucket",
              prefix: " logs/ ",
              filterText: " error ",
              sort: { column: "owner", direction: "asc", complete: true },
              loaded: true,
            },
            {
              id: "tab_bad_sort_direction",
              bucket: "bucket",
              prefix: " archive/ ",
              filterText: " json ",
              sort: { column: "name", direction: "sideways", complete: true },
              loaded: true,
            },
          ],
        }),
      );

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.tabs).toEqual([
        expect.objectContaining({
          id: "tab_bad_sort_column",
          prefix: " logs/ ",
          filterText: " error ",
          sort: undefined,
          loaded: false,
        }),
        expect.objectContaining({
          id: "tab_bad_sort_direction",
          prefix: " archive/ ",
          filterText: " json ",
          sort: undefined,
          loaded: false,
        }),
      ]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
