import { chmod, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppPaths } from "../app/paths.js";
import type { TabId } from "../../shared/types.js";
import { StateStore } from "./stateStore.js";
import { makeReport, tempPaths } from "./stateStoreTestHarness.js";

let root: string;
let paths: AppPaths;

beforeEach(async () => {
  ({ root, paths } = await tempPaths());
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function makeSecondaryTab() {
  return {
    id: "tab_secondary" as TabId,
    prefix: "logs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

function failFirstWrite(store: StateStore, message: string) {
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  vi.spyOn(store as unknown as { writeState(payload: string): Promise<void> }, "writeState")
    .mockImplementationOnce(async () => {
      started.resolve();
      await release.promise;
      throw new Error(message);
    })
    .mockResolvedValueOnce();
  return { started: started.promise, release: () => release.resolve() };
}

describe("StateStore persistence", () => {
  it("creates default state and persists tab updates as unloaded shells", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    expect(initial.tabs).toHaveLength(1);

    await store.updateTab({
      ...initial.tabs[0]!,
      bucket: "bucket",
      prefix: "logs/",
      loaded: true,
    });

    const reloaded = new StateStore(paths);
    const state = await reloaded.load();
    expect(state.tabs[0]?.bucket).toBe("bucket");
    expect(state.tabs[0]?.prefix).toBe("logs/");
    expect(state.tabs[0]?.loaded).toBe(false);
    expect((await stat(paths.stateFile)).mode & 0o777).toBe(0o600);
  });

  it("serializes overlapping state updates", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    const tab = initial.tabs[0]!;

    await Promise.all(
      Array.from({ length: 32 }, (_, index) =>
        store.updateTab({ ...tab, bucket: "bucket", prefix: `folder-${index}/` }),
      ),
    );

    const persisted = JSON.parse(await readFile(paths.stateFile, "utf8")) as {
      tabs: Array<{ prefix?: string }>;
    };
    expect(persisted.tabs[0]?.prefix).toBe("folder-31/");
  });

  it("repairs permissive existing state file permissions after load", async () => {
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
  });

  it("ignores unsupported future state schemas without rewriting the file on load", async () => {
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
  });
});

describe("StateStore write failures", () => {
  it("rolls back an in-memory tab update when persistence fails", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    await mkdir(`${paths.stateFile}.tmp`);

    await expect(
      store.updateTab({ ...initial.tabs[0]!, bucket: "archive", prefix: "logs/" }),
    ).rejects.toMatchObject({ code: "EISDIR" });

    expect(store.snapshot).toEqual(initial);
  });

  it("rolls back the in-memory close when persistence fails", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    await mkdir(`${paths.stateFile}.tmp`);

    await expect(store.closeTab(initial.tabs[0]!.id)).rejects.toMatchObject({ code: "EISDIR" });

    expect(store.snapshot).toEqual(initial);
  });

  it("preserves the latest overlapping tab update when an older write fails", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    const older = failFirstWrite(store, "older persistence failed");

    const firstUpdate = store.updateTab({ ...initial.tabs[0]!, prefix: "obsolete/" });
    await older.started;
    const latestUpdate = store.updateTab({ ...initial.tabs[0]!, prefix: "latest/" });
    older.release();

    await expect(firstUpdate).rejects.toThrow("older persistence failed");
    const updated = await latestUpdate;

    expect(updated.tabs[0]?.prefix).toBe("latest/");
    expect(store.snapshot).toEqual(updated);
  });

  it("preserves a concurrent tab update when close persistence fails", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    const close = failFirstWrite(store, "close persistence failed");

    const closePromise = store.closeTab(initial.tabs[0]!.id);
    await close.started;
    const concurrentTab = {
      ...initial.tabs[0]!,
      id: "tab_concurrent" as TabId,
      prefix: "concurrent/",
    };
    const updatePromise = store.updateTab(concurrentTab);
    close.release();

    await expect(closePromise).rejects.toThrow("close persistence failed");
    const updated = await updatePromise;

    expect(updated.activeTabId).toBe(concurrentTab.id);
    expect(updated.tabs).toContainEqual(concurrentTab);
    expect(store.snapshot).toEqual(updated);
  });
});

describe("StateStore close-tab persistence", () => {
  it("keeps at least one tab when closing the active tab", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    const state = await store.closeTab(initial.tabs[0]!.id);

    expect(state.tabs).toHaveLength(1);
    expect(state.activeTabId).toBe(state.tabs[0]?.id);
  });

  it("normalizes close-tab ids before mutating state", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    const primaryTabId = initial.tabs[0]!.id;
    await store.updateTab({ ...initial.tabs[0]!, prefix: "" });
    await store.updateTab(makeSecondaryTab());

    const state = await store.closeTab(" tab_secondary " as TabId);

    expect(state.activeTabId).toBe(primaryTabId);
    expect(state.tabs.map((tab) => tab.id)).toEqual([primaryTabId]);
  });

  it("keeps the active tab stable when closing an inactive tab", async () => {
    const store = new StateStore(paths);
    const initial = await store.load();
    const primaryTabId = initial.tabs[0]!.id;
    await store.updateTab(makeSecondaryTab());

    const state = await store.closeTab(primaryTabId);

    expect(state.activeTabId).toBe("tab_secondary");
    expect(state.tabs.map((tab) => tab.id)).toEqual(["tab_secondary"]);
  });

  it("selects the adjacent successor when closing an active middle tab", async () => {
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
  });

  it.each([
    ["blank", " "],
    ["unknown", "tab_missing"],
  ])("ignores %s close-tab ids without rewriting state", async (_label, tabId) => {
    const store = new StateStore(paths);
    const initial = await store.load();
    const rawBefore = await readFile(paths.stateFile, "utf8");

    const state = await store.closeTab(tabId as TabId);
    const rawAfter = await readFile(paths.stateFile, "utf8");

    expect(state).toEqual(initial);
    expect(rawAfter).toBe(rawBefore);
  });
});

describe("StateStore inputs", () => {
  it("normalizes update-tab and layout inputs while preserving runtime loaded state", async () => {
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
  });

  it("fails closed when update-tab receives a malformed loaded state", async () => {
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
  });
});

describe("StateStore recent report persistence", () => {
  it("persists only terminal recent operation reports", async () => {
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
  });

  it("does not rewrite unchanged recent operation reports", async () => {
    const store = new StateStore(paths);
    await store.load();
    const reports = [makeReport("op_done", "succeeded")];
    await store.setRecentReports(reports);
    const rawBefore = await readFile(paths.stateFile, "utf8");

    const state = await store.setRecentReports(reports);
    const rawAfter = await readFile(paths.stateFile, "utf8");

    expect(state.recentReports.map((report) => report.id)).toEqual(["op_done"]);
    expect(rawAfter).toBe(rawBefore);
  });
});
