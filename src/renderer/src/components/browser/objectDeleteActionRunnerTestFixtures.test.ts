import { describe, expect, it } from "vitest";
import {
  activeTab,
  connectionId,
  objectPage,
  objectRow,
  operationId,
  operationReport,
  prefixRow,
  source,
  tabId,
} from "./objectDeleteActionRunnerTestFixtures.js";

describe("objectDeleteActionRunnerTestFixtures", () => {
  it("keeps source and row fixture contracts stable", () => {
    expect(tabId).toBe("tab-1");
    expect(connectionId).toBe("connection-1");
    expect(source).toEqual({
      tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "docs/",
    });
    expect(objectRow).toEqual({
      id: "object:docs/report.txt",
      type: "object",
      key: "docs/report.txt",
      displayName: "report.txt",
      size: 1024,
    });
    expect(prefixRow).toEqual({
      id: "prefix:docs/photos/",
      type: "prefix",
      key: "docs/photos/",
      displayName: "photos",
    });
  });

  it("keeps active-tab and object-page fixture contracts stable", () => {
    expect(activeTab()).toEqual({
      id: tabId,
      connectionId,
      bucket: source.bucket,
      prefix: source.prefix,
      filterText: "",
      selectedKeys: [objectRow.key],
      selectedRowIds: [objectRow.id],
      loaded: true,
      historyBack: [],
      historyForward: [],
    });
    expect(activeTab({ bucket: "other-bucket" }).bucket).toBe("other-bucket");
    expect(objectPage()).toEqual({
      rows: [objectRow, prefixRow],
      isTruncated: false,
      loading: false,
      status: "Ready.",
      fullyLoaded: true,
    });
  });

  it("keeps operation-report fixture contracts stable", () => {
    expect(operationId).toBe("operation-1");
    expect(operationReport()).toEqual({
      id: operationId,
      kind: "delete",
      status: "queued",
      createdAt: "2026-06-22T00:00:00.000Z",
      updatedAt: "2026-06-22T00:00:00.000Z",
      summary: "Queued delete.",
      itemCount: 1,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    });
  });
});
