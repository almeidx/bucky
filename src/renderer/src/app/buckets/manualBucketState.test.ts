import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  STALE_MANUAL_BUCKET_STATUS,
  manualBucketDialogState,
  manualBucketSaveFailedObjectPage,
  manualBucketSavePlan,
  manualBucketSavedObjectPage,
  staleManualBucketObjectPage,
} from "./manualBucketState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

describe("manualBucketState", () => {
  it("builds manual bucket dialog state from an active connection tab", () => {
    expect(manualBucketDialogState(tab())).toEqual({
      kind: "manual-bucket",
      bucket: "",
      origin: "sidebar",
      source: {
        tabId,
        connectionId,
      },
    });
    expect(manualBucketDialogState(tab({ connectionId: undefined }))).toBeUndefined();
    expect(manualBucketDialogState(undefined)).toBeUndefined();
  });

  it("builds save plans from direct bucket names and S3 URIs", () => {
    expect(manualBucketSavePlan(connection(["backups"]), " logs ")).toEqual({
      alreadyPinned: false,
      bucket: "logs",
      pinnedBuckets: ["backups", "logs"],
    });
    expect(manualBucketSavePlan(connection(["backups"]), "S3://reports/archive/2026.csv")).toEqual({
      alreadyPinned: false,
      bucket: "reports",
      pinnedBuckets: ["backups", "reports"],
    });
    expect(manualBucketSavePlan(connection(["backups"]), "s3://reports%2Darchive/path")).toEqual({
      alreadyPinned: false,
      bucket: "reports-archive",
      pinnedBuckets: ["backups", "reports-archive"],
    });
  });

  it("skips invalid or empty bucket input", () => {
    expect(manualBucketSavePlan(connection(), "   ")).toBeUndefined();
    expect(manualBucketSavePlan(connection(), "logs/archive/")).toBeUndefined();
    expect(manualBucketSavePlan(connection(), "https://reports/archive")).toBeUndefined();
    expect(manualBucketSavePlan(connection(), "s3://bad%ZZ/path")).toBeUndefined();
    expect(manualBucketSavePlan(connection(), "s3://reports%2Farchive/path")).toBeUndefined();
  });

  it("detects already pinned buckets without duplicating names", () => {
    expect(manualBucketSavePlan(connection(["backups", "logs"]), "s3://logs/archive/")).toEqual({
      alreadyPinned: true,
      bucket: "logs",
      pinnedBuckets: ["backups", "logs"],
    });
  });

  it("builds stale and failure object-page states without dropping rows", () => {
    expect(staleManualBucketObjectPage(objectPage())).toEqual({
      ...objectPage(),
      status: STALE_MANUAL_BUCKET_STATUS,
    });
    expect(
      manualBucketSaveFailedObjectPage(objectPage(), new Error("Config file is read-only.")),
    ).toEqual({
      ...objectPage(),
      status: "Manual bucket save failed: Config file is read-only.",
    });
    expect(manualBucketSaveFailedObjectPage(objectPage(), "boom").status).toBe(
      "Manual bucket save failed: boom",
    );
    expect(manualBucketSavedObjectPage(objectPage(), "reports")).toEqual({
      ...objectPage(),
      status: "Pinned bucket reports for this connection.",
    });
  });
});

function connection(pinnedBuckets: string[] = []) {
  return { pinnedBuckets };
}

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "logs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    ...overrides,
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:logs/report.txt",
        type: "object",
        key: "logs/report.txt",
        displayName: "report.txt",
      },
    ],
    isTruncated: true,
    loading: false,
    status: "Loaded 1 row.",
    fullyLoaded: false,
  };
}
