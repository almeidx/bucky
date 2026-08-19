import { describe, expect, it } from "vitest";
import type { ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { UploadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  UPLOAD_QUEUED_STATUS,
  optimisticUploadLoadedRowsStatus,
  optimisticUploadObjectPage,
  uploadQueuedObjectPage,
} from "./uploadConfirmActionRunner.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "configs/",
};
const existingRow: ObjectRow = {
  id: "object:configs/app.json",
  type: "object",
  key: "configs/app.json",
  displayName: "app.json",
  size: 128,
};

describe("uploadOptimisticState", () => {
  it("builds queued upload statuses", () => {
    expect(UPLOAD_QUEUED_STATUS).toBe("Upload queued.");
    expect(optimisticUploadLoadedRowsStatus(0)).toBe("Upload queued.");
    expect(optimisticUploadLoadedRowsStatus(-1)).toBe("Upload queued.");
    expect(optimisticUploadLoadedRowsStatus(1)).toBe("Upload queued; added 1 loaded row.");
    expect(optimisticUploadLoadedRowsStatus(2)).toBe("Upload queued; added 2 loaded rows.");
    expect(optimisticUploadLoadedRowsStatus(1000)).toBe("Upload queued; added 1,000 loaded rows.");
  });

  it("preserves rows and only updates status for stale or basename-free uploads", () => {
    expect(uploadQueuedObjectPage(objectPage())).toEqual({
      ...objectPage(),
      status: "Upload queued.",
    });
    expect(
      optimisticUploadObjectPage(
        objectPage(),
        uploadDialog({ entries: [{ path: "/", kind: "directory" }] }),
      ),
    ).toEqual({
      ...objectPage(),
      status: "Upload queued.",
    });
  });

  it("adds optimistic rows after existing rows", () => {
    expect(
      optimisticUploadObjectPage(
        objectPage(),
        uploadDialog({ entries: [{ path: "/tmp/uploads/new-upload.json", kind: "file" }] }),
      ),
    ).toEqual({
      ...objectPage(),
      rows: [
        existingRow,
        {
          id: "object:configs/new-upload.json",
          type: "object",
          key: "configs/new-upload.json",
          displayName: "new-upload.json",
        },
      ],
      status: "Upload queued; added 1 loaded row.",
    });
  });

  it("adds optimistic directory prefixes with refreshed-row identity", () => {
    expect(
      optimisticUploadObjectPage(
        objectPage(),
        uploadDialog({ entries: [{ path: "/tmp/uploads/site", kind: "directory" }] }),
      ),
    ).toEqual({
      ...objectPage(),
      rows: [
        existingRow,
        {
          id: "prefix:configs/site/",
          type: "prefix",
          key: "configs/site/",
          displayName: "site",
        },
      ],
      status: "Upload queued; added 1 loaded row.",
    });
  });

  it("deduplicates optimistic rows by remote key while preserving merge order", () => {
    expect(
      optimisticUploadObjectPage(
        objectPage(),
        uploadDialog({
          entries: [
            { path: "/tmp/uploads/site-a/report.json", kind: "file" },
            { path: "/tmp/uploads/site-b/report.json", kind: "file" },
            { path: "/tmp/uploads/second.json", kind: "file" },
          ],
        }),
      ),
    ).toEqual({
      ...objectPage(),
      rows: [
        existingRow,
        {
          id: "object:configs/report.json",
          type: "object",
          key: "configs/report.json",
          displayName: "report.json",
        },
        {
          id: "object:configs/second.json",
          type: "object",
          key: "configs/second.json",
          displayName: "second.json",
        },
      ],
      status: "Upload queued; added 2 loaded rows.",
    });
  });

  it("keeps queued status when all optimistic rows already exist", () => {
    expect(
      optimisticUploadObjectPage(
        objectPage(),
        uploadDialog({ entries: [{ path: "/tmp/uploads/app.json", kind: "file" }] }),
      ),
    ).toEqual({
      ...objectPage(),
      rows: [
        {
          id: "object:configs/app.json",
          type: "object",
          key: "configs/app.json",
          displayName: "app.json",
        },
      ],
      status: "Upload queued.",
    });
  });
});

function uploadDialog(overrides: Partial<UploadDialogState> = {}): UploadDialogState {
  return {
    kind: "upload",
    source,
    prefix: "configs/",
    entries: [{ path: "/tmp/uploads/new-upload.json", kind: "file" }],
    conflictPolicy: "overwrite",
    ...overrides,
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [existingRow],
    isTruncated: false,
    loading: false,
    status: "Loaded configs.",
    fullyLoaded: true,
  };
}
