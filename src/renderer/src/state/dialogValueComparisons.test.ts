import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import type { MetadataDialogValues } from "./dialogState.js";
import {
  areBrowseTabsSameLocation,
  areMetadataDialogValuesEqual,
  areObjectRowsEqual,
  areStringArraysEqual,
  areStringRecordsEqual,
} from "./dialogValueComparisons.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const tab: BrowseTabState = {
  id: tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "logs/",
  filterText: "",
  selectedKeys: [],
  loaded: true,
};

const rows: ObjectRow[] = [
  {
    id: "object:logs/manifest.json",
    type: "object",
    key: "logs/manifest.json",
    displayName: "manifest.json",
  },
];

describe("dialogValueComparisons", () => {
  it("compares order-sensitive string arrays", () => {
    expect(areStringArraysEqual(["a", "b"], ["a", "b"])).toBe(true);
    expect(areStringArraysEqual(["a", "b"], ["b", "a"])).toBe(false);
    expect(areStringArraysEqual(["a"], ["a", "b"])).toBe(false);
  });

  it("compares unordered string records", () => {
    expect(areStringRecordsEqual({ a: "1", b: "2" }, { b: "2", a: "1" })).toBe(true);
    expect(areStringRecordsEqual({ a: "1" }, { a: "1", b: "2" })).toBe(false);
    expect(areStringRecordsEqual({ a: "1" }, { a: "2" })).toBe(false);
  });

  it("compares browse-tab locations without view-state noise", () => {
    expect(areBrowseTabsSameLocation(tab, { ...tab, filterText: "filtered" })).toBe(true);
    expect(areBrowseTabsSameLocation(tab, { ...tab, prefix: "other/" })).toBe(false);
    expect(areBrowseTabsSameLocation(undefined, tab)).toBe(false);
  });

  it("compares object-row identity fields only", () => {
    expect(areObjectRowsEqual(rows, [{ ...rows[0]!, displayName: "Manifest" }])).toBe(true);
    expect(areObjectRowsEqual(rows, [{ ...rows[0]!, key: "other" }])).toBe(false);
  });

  it("compares persisted metadata dialog values", () => {
    const metadata: MetadataDialogValues = {
      contentType: "application/json",
      contentDisposition: "",
      contentEncoding: "",
      cacheControl: "",
      userMetadata: { owner: "ops" },
    };

    expect(areMetadataDialogValuesEqual(metadata, { ...metadata })).toBe(true);
    expect(
      areMetadataDialogValuesEqual(metadata, {
        ...metadata,
        userMetadata: { owner: "dev" },
      }),
    ).toBe(false);
  });
});
