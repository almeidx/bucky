import { describe, expect, it } from "vitest";
import { isRenameDisabled } from "../../../dialogs/renameDialogSubmitState.js";
import { objectRenamePlanForDialog } from "./objectRenameActionHelpers.js";
import {
  activeTab,
  connectionId,
  objectPage,
  objectRow,
  operationId,
  operationReport,
  renameDialog,
  source,
  tabId,
} from "./objectRenameActionRunnerTestFixtures.js";

describe("objectRenameActionRunnerTestFixtures", () => {
  it("keeps source and object-row fixture contracts stable", () => {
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
  });

  it("keeps rename dialog and active-tab fixture contracts stable", () => {
    expect(renameDialog()).toEqual({
      kind: "rename",
      rows: [objectRow],
      source,
      operation: "move",
      destinationBucket: source.bucket,
      destinationPrefix: source.prefix,
      remoteConflictPolicy: "cancel",
      singleObjectName: "archive.txt",
      typed: "",
    });
    expect(renameDialog({ singleObjectName: "report.txt" }).singleObjectName).toBe("report.txt");
    expect(isRenameDisabled(renameDialog())).toBe(false);
    expect(objectRenamePlanForDialog(renameDialog()).plan.items).toEqual([
      expect.objectContaining({
        sourceKey: "docs/report.txt",
        destinationKey: "docs/archive.txt",
      }),
    ]);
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
    expect(activeTab({ prefix: "archive/" }).prefix).toBe("archive/");
  });

  it("keeps object-page and operation-report fixture contracts stable", () => {
    expect(objectPage()).toEqual({
      rows: [objectRow],
      isTruncated: false,
      loading: false,
      status: "Ready.",
      fullyLoaded: true,
    });
    expect(operationId).toBe("operation-1");
    expect(operationReport()).toEqual({
      id: operationId,
      kind: "rename",
      status: "queued",
      createdAt: "2026-06-22T00:00:00.000Z",
      updatedAt: "2026-06-22T00:00:00.000Z",
      summary: "Queued rename.",
      itemCount: 1,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    });
  });
});
