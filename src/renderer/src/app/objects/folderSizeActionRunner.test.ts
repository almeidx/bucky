import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createFolderSizeActionRunner } from "./folderSizeActionRunner.js";

describe("folderSizeActionRunner", () => {
  it("stores the calculated size on the matching folder row without changing page status", async () => {
    const folder = folderRow();
    const harness = createHarness(folder);

    await harness.actions.calculateFolderSize(folder);

    expect(harness.calculateFolderSize).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      prefix: "archives/",
    });
    expect(harness.page()).toEqual({
      rows: [{ ...folder, size: 12_345 }],
      isTruncated: false,
      loading: false,
      status: "End of prefix.",
      fullyLoaded: true,
    });
  });

  it("does not write a completed size into a different active location", async () => {
    const folder = folderRow();
    const harness = createHarness(folder, { staleOnResponse: true });

    await harness.actions.calculateFolderSize(folder);

    expect(harness.page().rows).toEqual([folder]);
  });
});

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

function createHarness(folder: ObjectRow, options: { staleOnResponse?: boolean } = {}) {
  let currentTab = activeTab();
  let page: ObjectPageState = {
    rows: [folder],
    isTruncated: false,
    loading: false,
    status: "End of prefix.",
    fullyLoaded: true,
  };
  const calculateFolderSize = vi.fn<BuckyApi["calculateFolderSize"]>(async () => {
    if (options.staleOnResponse) {
      currentTab = activeTab({ prefix: "next/" });
    }
    return {
      bucket: "example-backups",
      prefix: "archives/",
      objectCount: 42,
      totalBytes: 12_345,
    };
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });

  return {
    actions: createFolderSizeActionRunner({
      activeTab: currentTab,
      api: { calculateFolderSize },
      latestActiveTab: () => currentTab,
      setObjectPage,
    }),
    calculateFolderSize,
    page: () => page,
  };
}

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: true,
    ...overrides,
  };
}

function folderRow(): ObjectRow {
  return makeObjectRow({ key: "archives/", prefix: "", type: "prefix" });
}
