import { describe, expect, it } from "vitest";
import {
  activeTab,
  connectionId,
  objectDetails,
  objectPage,
  objectSource,
  previewResult,
  tabId,
} from "./objectDetailDialogActionRunnerTestFixtures.js";

describe("objectDetailDialogActionRunnerTestFixtures", () => {
  it("keeps source and active-tab fixture contracts stable", () => {
    expect(connectionId).toBe("connection-1");
    expect(tabId).toBe("tab-1");
    expect(objectSource).toEqual({
      tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "reports/",
    });
    expect(activeTab()).toEqual({
      id: tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "reports/",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: true,
      historyBack: [],
      historyForward: [],
    });
  });

  it("keeps detail, page, and preview fixture contracts stable", () => {
    expect(objectDetails()).toEqual({
      bucket: "example-backups",
      checksum: { sha256: "abc123" },
      contentDisposition: undefined,
      contentEncoding: undefined,
      contentType: "application/json",
      detectedRegion: "us-east-1",
      escapedKey: "reports/manifest.json",
      etag: "3fb17d47-1",
      key: "reports/manifest.json",
      lastModified: "2026-06-22T00:00:00.000Z",
      metadata: { owner: "ops" },
      s3Uri: "s3://example-backups/reports/manifest.json",
      size: 3481,
      storageClass: "Standard",
      tags: { env: "prod" },
    });
    expect(objectPage()).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Ready.",
      fullyLoaded: true,
    });
    expect(previewResult()).toEqual({
      bytesFetched: 2,
      contentType: "application/json",
      kind: "text",
      text: "{}",
      title: "manifest.json",
    });
  });
});
