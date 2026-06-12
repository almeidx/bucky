import { chmod, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { StateStore } from "./stateStore.js";
import type { AppPaths } from "./paths.js";
import type { OperationId, OperationReport, TabId } from "../shared/types.js";

describe("StateStore", () => {
  it("creates default state and persists tab updates as unloaded shells", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      const initial = await store.load();
      expect(initial.tabs).toHaveLength(1);

      const tab = {
        ...initial.tabs[0]!,
        bucket: "bucket",
        prefix: "logs/",
        loaded: true,
      };
      await store.updateTab(tab);

      const reloaded = new StateStore(paths);
      const state = await reloaded.load();
      expect(state.tabs[0]?.bucket).toBe("bucket");
      expect(state.tabs[0]?.prefix).toBe("logs/");
      expect(state.tabs[0]?.loaded).toBe(false);
      expect((await stat(paths.stateFile)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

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

  it("repairs permissive existing state file permissions after load", async () => {
    const { root, paths } = await tempPaths();
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_permissive",
          tabs: [{ id: "tab_permissive", bucket: "bucket", prefix: "logs/", loaded: true }],
        }),
      );
      await chmod(paths.stateFile, 0o644);

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.activeTabId).toBe("tab_permissive");
      expect(state.tabs[0]?.loaded).toBe(false);
      expect((await stat(paths.stateFile)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores unsupported future state schemas without rewriting the file on load", async () => {
    const { root, paths } = await tempPaths();
    try {
      const futureState = JSON.stringify(
        {
          schemaVersion: 2,
          activeTabId: "tab_future",
          tabs: [
            {
              id: "tab_future",
              connectionId: "conn_future",
              bucket: "future",
              prefix: "logs/",
              loaded: true,
            },
          ],
          layout: {
            inspectorOpen: false,
            transferDrawerOpen: false,
            diagnosticsOpen: true,
          },
        },
        null,
        2,
      );
      await writeFile(paths.stateFile, futureState);

      const store = new StateStore(paths);
      const state = await store.load();

      expect(state.schemaVersion).toBe(1);
      expect(state.tabs).toHaveLength(1);
      expect(state.tabs[0]?.id).not.toBe("tab_future");
      expect(state.tabs[0]?.bucket).toBeUndefined();
      expect(state.layout).toEqual({
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      });
      expect(await readFile(paths.stateFile, "utf8")).toBe(futureState);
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

  it("persists only terminal recent operation reports", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      await store.load();
      await store.setRecentReports([
        makeReport("op_done", "succeeded"),
        makeReport("op_running", "running"),
        makeReport("op_failed", "failed"),
      ]);

      const reloaded = new StateStore(paths);
      const state = await reloaded.load();

      expect(state.recentReports.map((report) => report.id)).toEqual(["op_done", "op_failed"]);
      expect(state.recentReports.map((report) => report.status)).toEqual(["succeeded", "failed"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not rewrite unchanged recent operation reports", async () => {
    const { root, paths } = await tempPaths();
    try {
      const store = new StateStore(paths);
      await store.load();
      const reports = [makeReport("op_done", "succeeded")];
      await store.setRecentReports(reports);
      const rawBefore = await readFile(paths.stateFile, "utf8");

      const state = await store.setRecentReports(reports);
      const rawAfter = await readFile(paths.stateFile, "utf8");

      expect(state.recentReports.map((report) => report.id)).toEqual(["op_done"]);
      expect(rawAfter).toBe(rawBefore);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function tempPaths(): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), "bucky-state-"));
  const paths: AppPaths = {
    configDir: root,
    stateDir: root,
    logDir: root,
    tempDir: root,
    configFile: join(root, "config.toml"),
    stateFile: join(root, "state.json"),
    partialRegistryFile: join(root, "partials.json"),
  };
  return { root, paths };
}

function makeReport(id: string, status: OperationReport["status"]): OperationReport {
  return {
    id: id as OperationId,
    kind: "download",
    status,
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:01.000Z",
    summary: `${id} ${status}`,
    itemCount: 0,
    succeeded: status === "succeeded" ? 1 : 0,
    failed: status === "failed" ? 1 : 0,
    canceled: status === "canceled" ? 1 : 0,
    details: [],
  };
}
