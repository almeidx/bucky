import { describe, expect, it } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import * as baseFixtures from "./appControllerStateModelBaseTestFixtures.js";
import * as snapshotFixtures from "./appControllerStateModelSnapshotTestFixtures.js";
import * as storeFixtures from "./appControllerStateModelStoreTestFixtures.js";
import {
  activeTab,
  bucketSummary,
  connectionId,
  objectPage,
  objectRow,
  operationReport,
  rendererSnapshot,
  tabId,
  transferItem,
} from "./appControllerStateModelTestFixtures.js";

describe("appControllerStateModelTestFixtures", () => {
  it("keeps the fixture barrel exports wired to the split modules", () => {
    expect(activeTab).toBe(baseFixtures.activeTab);
    expect(connectionId).toBe(baseFixtures.connectionId);
    expect(objectRow).toBe(baseFixtures.objectRow);
    expect(tabId).toBe(baseFixtures.tabId);
    expect(rendererSnapshot).toBe(snapshotFixtures.rendererSnapshot);
    expect(bucketSummary).toBe(storeFixtures.bucketSummary);
    expect(objectPage).toBe(storeFixtures.objectPage);
    expect(operationReport).toBe(storeFixtures.operationReport);
    expect(transferItem).toBe(storeFixtures.transferItem);
  });

  it("keeps active-tab, row, and object-page fixture contracts stable", () => {
    expect(connectionId).toBe("connection-1");
    expect(tabId).toBe("tab-1");
    expect(objectRow).toEqual({
      id: "object:docs/report.txt",
      type: "object",
      key: "docs/report.txt",
      displayName: "report.txt",
      size: 1024,
    });
    expect(activeTab()).toEqual({
      id: tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "docs/",
      filterText: "",
      sort: { column: "name", direction: "asc", complete: true },
      selectedKeys: [objectRow.key],
      selectedRowIds: [objectRow.id],
      loaded: true,
      historyBack: [],
      historyForward: [],
    });
    expect(activeTab({ prefix: "archive/" }).prefix).toBe("archive/");
    expect(objectPage()).toEqual({
      rows: [objectRow],
      isTruncated: false,
      loading: false,
      status: "Ready.",
      fullyLoaded: true,
    });
  });

  it("keeps renderer snapshot defaults and override behavior stable", () => {
    const overrideTab = activeTab({ id: "tab-override" as TabId, prefix: "override/" });
    const snapshot = rendererSnapshot({
      capabilities: { importAwsReadable: true },
      state: {
        activeTabId: overrideTab.id,
        layout: {
          inspectorOpen: false,
          transferDrawerOpen: true,
          diagnosticsOpen: true,
        },
        tabs: [overrideTab],
      },
    });

    expect(snapshot.config.connections[0]).toMatchObject({
      id: connectionId,
      displayName: "Local Object Store",
      bucketRegions: { "example-backups": "eu-west-1" },
      status: "verified",
    });
    expect(snapshot.state.activeTabId).toBe(overrideTab.id);
    expect(snapshot.state.tabs).toEqual([overrideTab]);
    expect(snapshot.state.layout).toEqual({
      inspectorOpen: false,
      transferDrawerOpen: true,
      diagnosticsOpen: true,
    });
    expect(snapshot.capabilities.importAwsReadable).toBe(true);
    expect(snapshot.capabilities.importRcloneReadable).toBe(false);
  });

  it("keeps bucket, transfer, and report fixture contracts stable", () => {
    const bucket = bucketSummary();
    const transfer = transferItem();
    const report = operationReport();

    expect(bucket).toEqual({
      name: "example-backups",
      status: "verified",
      manuallyPinned: false,
    });
    expect(transfer).toEqual({
      id: "transfer-1",
      operationId: "operation-1",
      kind: "download",
      status: "running",
      connectionId,
      bucket: "example-backups",
      key: objectRow.key,
      destination: "/tmp/report.txt",
      bytesDone: 512,
      bytesTotal: 1024,
      startedAt: "2026-06-22T00:00:00.000Z",
      attempts: 1,
      message: "Downloading.",
    });
    expect(report).toEqual({
      id: "operation-1",
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-22T00:00:00.000Z",
      updatedAt: "2026-06-22T00:00:01.000Z",
      summary: "Deleted 1 object.",
      itemCount: 1,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [],
    });
    expect(transfer.operationId).toBe(report.id);
    expect(transfer.bucket).toBe(bucket.name);
    expect(transfer.key).toBe(objectRow.key);
  });
});
