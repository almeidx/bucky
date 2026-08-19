import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import {
  clearedDeletedBucketTab,
  clearedDeletedBucketTabs,
  closeMatchingDeleteBucketDialog,
  deletedBucketObjectPage,
  deletedBucketPinRemovalRequest,
  removeDeletedBucket,
  removePinnedBucketName,
} from "./bucketDeleteState.js";
import { activeTab, bucket, deleteDialog, source } from "./bucketDeleteStateTestHelpers.js";

describe("bucket delete cleanup state", () => {
  it("closes only matching delete-bucket dialogs and filters deleted buckets", () => {
    const dialog = deleteDialog();
    const other = deleteDialog({ bucket: bucket({ name: "logs" }), typed: "logs" });
    const differentSource = deleteDialog({
      source: { ...source, tabId: "other-tab" as TabId },
    });

    expect(closeMatchingDeleteBucketDialog(dialog, bucket(), source)).toEqual({ kind: "none" });
    expect(closeMatchingDeleteBucketDialog(other, bucket(), source)).toBe(other);
    expect(closeMatchingDeleteBucketDialog(differentSource, bucket(), source)).toBe(
      differentSource,
    );
    expect(removeDeletedBucket([bucket(), bucket({ name: "logs" })], "logs")).toEqual([bucket()]);
  });

  it("builds cleared active-tab and object-page state after active bucket deletion", () => {
    expect(clearedDeletedBucketTab(activeTab, source, "example-backups")).toEqual({
      ...activeTab,
      bucket: undefined,
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    });
    expect(clearedDeletedBucketTab(activeTab, source, "logs")).toBeUndefined();
    expect(clearedDeletedBucketTab(undefined, source, "example-backups")).toBeUndefined();
    expect(
      clearedDeletedBucketTab(
        { ...activeTab, id: "other-tab" as TabId },
        source,
        "example-backups",
      ),
    ).toBeUndefined();
    expect(
      clearedDeletedBucketTab(
        { ...activeTab, connectionId: "connection-2" as ConnectionId },
        source,
        "example-backups",
      ),
    ).toBeUndefined();

    expect(deletedBucketObjectPage(false, "example-backups")).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Deleted bucket example-backups. Choose a bucket.",
      fullyLoaded: false,
    });
    expect(deletedBucketObjectPage(true, "missing-archive")).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Removed pinned bucket missing-archive. Choose a bucket.",
      fullyLoaded: false,
    });
  });

  it("removes only the deleted bucket from local pinned bucket names", () => {
    expect(removePinnedBucketName(["example-backups", "logs", "logs"], "logs")).toEqual([
      "example-backups",
    ]);
    expect(removePinnedBucketName(["example-backups"], "missing")).toEqual(["example-backups"]);
    expect(deletedBucketPinRemovalRequest(undefined, source, "example-backups")).toBeUndefined();
    expect(
      deletedBucketPinRemovalRequest(
        {
          config: {
            connections: [
              {
                id: source.connectionId,
                pinnedBuckets: ["example-backups", "logs"],
              },
            ],
          },
        } as Parameters<typeof deletedBucketPinRemovalRequest>[0],
        source,
        "example-backups",
      ),
    ).toEqual({ id: source.connectionId, pinnedBuckets: ["logs"] });
  });

  it("clears every matching persisted tab without touching other connections", () => {
    const matchingInactive = { ...activeTab, id: "tab-2" as TabId };
    const otherConnection = {
      ...activeTab,
      id: "tab-3" as TabId,
      connectionId: "connection-2" as ConnectionId,
    };

    const cleared = clearedDeletedBucketTabs(
      [activeTab, matchingInactive, otherConnection],
      source,
      "example-backups",
    );

    expect(cleared).toHaveLength(2);
    expect(cleared.map((item) => item.id)).toEqual([activeTab.id, matchingInactive.id]);
    expect(cleared.every((item) => item.bucket === undefined && item.loaded === false)).toBe(true);
  });
});
