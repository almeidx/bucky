import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { resetRequestLifecycle } from "../../state/requestLifecycleStore.js";
import { createFolderSizeActionRunner } from "./folderSizeActionRunner.js";

describe("folderSizeActionRunner", () => {
  afterEach(resetRequestLifecycle);

  it("stores the calculated size on the matching folder row and reports completion", async () => {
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
      status: "Calculated 1 folder size.",
      fullyLoaded: true,
    });
  });

  it("does not write a completed size into a different active location", async () => {
    const folder = folderRow();
    const harness = createHarness(folder, { staleOnResponse: true });

    await harness.actions.calculateFolderSize(folder);

    expect(harness.page().rows).toEqual([folder]);
  });

  it("deduplicates a batch, prevents repeat work, and reports a partial outcome", async () => {
    const first = folderRow();
    const second = makeObjectRow({ key: "backups/", prefix: "", type: "prefix" });
    const firstResult =
      Promise.withResolvers<Awaited<ReturnType<BuckyApi["calculateFolderSize"]>>>();
    const secondResult =
      Promise.withResolvers<Awaited<ReturnType<BuckyApi["calculateFolderSize"]>>>();
    let page: ObjectPageState = {
      rows: [first, second],
      isTruncated: false,
      loading: false,
      status: "End of prefix.",
      fullyLoaded: true,
    };
    const calculateFolderSize = vi.fn<BuckyApi["calculateFolderSize"]>((input) =>
      input.prefix === first.key ? firstResult.promise : secondResult.promise,
    );
    const actions = createFolderSizeActionRunner({
      api: { calculateFolderSize },
      latestActiveTab: activeTab,
      setObjectPage: (update) => {
        page = typeof update === "function" ? update(page) : update;
      },
    });

    const pending = actions.calculateFolderSize([first, { ...first }, second]);
    await Promise.resolve();
    expect(calculateFolderSize).toHaveBeenCalledTimes(2);
    expect(page.status).toBe("Calculating folder sizes: 0 of 2 complete.");

    await actions.calculateFolderSize([first, second]);
    expect(calculateFolderSize).toHaveBeenCalledTimes(2);

    firstResult.resolve({
      bucket: "example-backups",
      objectCount: 2,
      prefix: first.key,
      totalBytes: 2048,
    });
    secondResult.reject(new Error("Access denied"));
    await pending;

    expect(page.rows).toEqual([{ ...first, size: 2048 }, second]);
    expect(page.status).toBe("Calculated 1 of 2 folder sizes; 1 failed: Access denied");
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
