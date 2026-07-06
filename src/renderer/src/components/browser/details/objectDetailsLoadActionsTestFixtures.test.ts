import { describe, expect, it } from "vitest";
import {
  activeTab,
  activeTabForSource,
  bucket,
  connectionId,
  key,
  normalizedError,
  objectDetails,
  objectPage,
  source,
  tabId,
} from "./objectDetailsLoadActionsTestFixtures.js";

describe("objectDetailsLoadActionsTestFixtures", () => {
  it("keeps source and tab fixture contracts stable", () => {
    expect(connectionId).toBe("connection-1");
    expect(tabId).toBe("tab-1");
    expect(bucket).toBe("example-backups");
    expect(key).toBe("manifest.json");
    expect(source()).toEqual({
      tabId,
      connectionId,
      bucket,
      prefix: "",
    });
    expect(activeTabForSource()).toEqual({
      id: tabId,
      connectionId,
      bucket,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: true,
      historyBack: [],
      historyForward: [],
    });
    expect(activeTab({ id: tabId })).toMatchObject({
      id: tabId,
      prefix: "",
      loaded: true,
    });
  });

  it("keeps detail, error, and page fixture contracts stable", () => {
    expect(objectDetails()).toEqual({
      bucket,
      key,
      escapedKey: key,
      s3Uri: `s3://${bucket}/${key}`,
      size: 3481,
      contentType: "application/json",
      metadata: {},
    });
    expect(normalizedError("network", "The provider is offline.")).toEqual({
      category: "network",
      title: "Provider error",
      message: "The provider is offline.",
      hint: "Try again.",
    });
    expect(objectPage()).toEqual({
      rows: [],
      isTruncated: false,
      loading: true,
      status: "Loading details...",
      fullyLoaded: false,
    });
  });
});
