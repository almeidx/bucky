import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import {
  isObjectKeyDeletedByRequest,
  isPreviewableObjectRow,
  isRowDeletedByRequest,
  mergeRows,
  objectRowsForIds,
  selectedRowIdsForTab,
  selectedRowsForTab,
  uniqueStrings,
  upsertVisibleBucket,
} from "./appCollectionState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const prefixRow: ObjectRow = {
  displayName: "logs/",
  id: "prefix:logs/",
  key: "logs/",
  type: "prefix",
};
const folderMarkerRow: ObjectRow = {
  displayName: "logs/",
  id: "object:logs/",
  key: "logs/",
  type: "object",
};
const objectRow: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

const rows = [prefixRow, folderMarkerRow, objectRow];

describe("appCollectionState", () => {
  it("merges rows by stable row id while preserving existing order", () => {
    const updatedObjectRow = { ...objectRow, size: 128 };
    const nextRow: ObjectRow = {
      displayName: "README.md",
      id: "object:README.md",
      key: "README.md",
      type: "object",
    };

    expect(mergeRows([prefixRow, objectRow], [updatedObjectRow, nextRow])).toEqual([
      prefixRow,
      updatedObjectRow,
      nextRow,
    ]);
  });

  it("prefers persisted selected row ids and falls back to selected keys", () => {
    expect(
      selectedRowIdsForTab(makeTab({ selectedRowIds: ["object:manifest.json"] }), rows),
    ).toEqual(["object:manifest.json"]);
    expect(selectedRowIdsForTab(makeTab({ selectedKeys: ["logs/"] }), rows)).toEqual([
      "prefix:logs/",
      "object:logs/",
    ]);
    expect(selectedRowsForTab(makeTab({ selectedKeys: ["logs/"] }), rows)).toEqual([
      prefixRow,
      folderMarkerRow,
    ]);
    expect(selectedRowsForTab(undefined, rows)).toEqual([]);
  });

  it("maps row ids back to rows and preserves stable unique strings", () => {
    expect(objectRowsForIds(rows, ["object:manifest.json", "missing", "prefix:logs/"])).toEqual([
      objectRow,
      prefixRow,
    ]);
    expect(uniqueStrings(["a", "b", "a", "c", "b"])).toEqual(["a", "b", "c"]);
  });

  it("adds manually pinned visible buckets without duplicating existing buckets", () => {
    const buckets: BucketSummary[] = [
      { name: "example-backups", status: "verified", manuallyPinned: false },
    ];

    expect(upsertVisibleBucket(buckets, "example-backups")).toBe(buckets);
    expect(upsertVisibleBucket(buckets, "logs", "error")).toEqual([
      ...buckets,
      { name: "logs", status: "error", manuallyPinned: true },
    ]);
  });

  it("classifies previewable rows and delete-request matches", () => {
    const deletedKeys = new Set(["manifest.json"]);
    const deletedPrefixes = ["logs/"];

    expect(isPreviewableObjectRow(objectRow)).toBe(true);
    expect(isPreviewableObjectRow(prefixRow)).toBe(false);
    expect(isPreviewableObjectRow(undefined)).toBe(false);
    expect(isRowDeletedByRequest(prefixRow, deletedKeys, deletedPrefixes)).toBe(true);
    expect(isRowDeletedByRequest(folderMarkerRow, deletedKeys, deletedPrefixes)).toBe(true);
    expect(isRowDeletedByRequest(objectRow, deletedKeys, deletedPrefixes)).toBe(true);
    expect(isObjectKeyDeletedByRequest("logs/app.log", deletedKeys, deletedPrefixes)).toBe(true);
    expect(isObjectKeyDeletedByRequest("README.md", deletedKeys, deletedPrefixes)).toBe(false);
  });
});

function makeTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId,
    filterText: "",
    id: tabId,
    loaded: false,
    prefix: "",
    selectedKeys: [],
    ...patch,
  };
}
