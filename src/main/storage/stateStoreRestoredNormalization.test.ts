import { rm, writeFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AppPaths } from "../app/paths.js";
import type { AppState, TabId } from "../../shared/types.js";
import { StateStore } from "./stateStore.js";
import { tempPaths } from "./stateStoreTestHarness.js";

let root: string;
let paths: AppPaths;

beforeEach(async () => {
  ({ root, paths } = await tempPaths());
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function loadRestored(restored: unknown): Promise<AppState> {
  await writeFile(paths.stateFile, JSON.stringify(restored));
  return await new StateStore(paths).load();
}

describe("StateStore restored state normalization", () => {
  it("normalizes old or partial state files", async () => {
    const state = await loadRestored({
      tabs: [{ id: "tab_old" as TabId, bucket: "bucket", prefix: "tmp/", loaded: true }],
      layout: { diagnosticsOpen: true },
    });

    expect(state.schemaVersion).toBe(1);
    expect(state.activeTabId).toBe("tab_old");
    expect(state.tabs[0]?.loaded).toBe(false);
    expect(state.tabs[0]?.historyBack).toEqual([]);
    expect(state.tabs[0]?.historyForward).toEqual([]);
    expect(state.layout.inspectorOpen).toBe(true);
    expect(state.layout.diagnosticsOpen).toBe(true);
  });

  it("normalizes malformed restored shells and drops transient fields", async () => {
    const state = await loadRestored({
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
    });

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
  });

  it("normalizes restored internal ids without trimming literal key state", async () => {
    const state = await loadRestored({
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
    });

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
  });
});

describe("StateStore restored tab identity", () => {
  it("falls back to the first restored tab when the saved active tab is missing", async () => {
    const state = await loadRestored({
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
    });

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
  });

  it("deduplicates restored tab ids while preserving the first active shell", async () => {
    const state = await loadRestored({
      activeTabId: "tab_duplicate" as TabId,
      tabs: [
        { id: "tab_duplicate" as TabId, bucket: "primary", prefix: "current/", loaded: true },
        { id: "tab_duplicate" as TabId, bucket: "secondary", prefix: "archive/", loaded: true },
      ],
    });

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
  });
});

describe("StateStore restored malformed tab entries", () => {
  it("drops non-object restored tab entries before active-tab fallback", async () => {
    const state = await loadRestored({
      activeTabId: "tab_malformed" as TabId,
      tabs: [
        "tab_malformed",
        null,
        ["tab_array"],
        { id: "tab_valid" as TabId, bucket: "bucket", prefix: "kept/", loaded: true },
      ],
    });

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
  });

  it.each([
    ["entries are all malformed", ["bad", null, 42]],
    ["tabs is not an array", { id: "tab_object", bucket: "bucket" }],
  ])("falls back to default state when restored tab %s", async (_label, tabs) => {
    const state = await loadRestored({ activeTabId: "tab_missing" as TabId, tabs });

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
  });
});

describe("StateStore restored view state normalization", () => {
  it("preserves valid restored sort, selection, layout, and history shell state", async () => {
    const state = await loadRestored({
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
    });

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
  });

  it("drops malformed restored sort metadata while preserving literal view text", async () => {
    const malformedSorts = [
      {
        id: "tab_bad_sort_column",
        prefix: " logs/ ",
        filterText: " error ",
        sort: { column: "owner", direction: "asc", complete: true },
      },
      {
        id: "tab_bad_sort_direction",
        prefix: " archive/ ",
        filterText: " json ",
        sort: { column: "name", direction: "sideways", complete: true },
      },
    ];
    const state = await loadRestored({
      tabs: malformedSorts.map((tab) => ({ ...tab, bucket: "bucket", loaded: true })),
    });

    expect(state.tabs).toEqual(
      malformedSorts.map(({ id, prefix, filterText }) =>
        expect.objectContaining({ id, prefix, filterText, sort: undefined, loaded: false }),
      ),
    );
  });
});
