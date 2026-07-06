import { describe, expect, it } from "vitest";
import {
  connectionId,
  existingRow,
  listResult,
  nextRow,
  objectPage,
  tab,
  tabId,
} from "./prefixPrefetchRunnerTestFixtures.js";

describe("prefixPrefetchRunnerTestFixtures", () => {
  it("keeps row and tab fixture contracts stable", () => {
    expect(connectionId).toBe("connection-1");
    expect(tabId).toBe("tab-1");
    expect(existingRow).toEqual({
      id: "object:logs/existing.log",
      type: "object",
      key: "logs/existing.log",
      displayName: "existing.log",
    });
    expect(nextRow).toEqual({
      id: "object:logs/next.log",
      type: "object",
      key: "logs/next.log",
      displayName: "next.log",
    });
    expect(tab()).toEqual({
      id: tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "logs/",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: true,
    });
  });

  it("keeps object-page and list-result fixture contracts stable", () => {
    expect(objectPage()).toEqual({
      rows: [existingRow],
      continuationToken: "page-2",
      isTruncated: true,
      loading: false,
      status: "Loaded first page.",
      fullyLoaded: false,
    });
    expect(listResult()).toEqual({
      bucket: "example-backups",
      prefix: "logs/",
      rows: [nextRow],
      isTruncated: false,
      loadedCount: 2,
      statusMessage: "End of prefix.",
    });
  });
});
