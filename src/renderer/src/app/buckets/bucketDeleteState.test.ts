import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import {
  clearedDeletedBucketTab,
  clearedDeletedBucketTabs,
  closeMatchingDeleteBucketDialog,
  removeDeletedBucket,
} from "./bucketDeleteCleanupState.js";
import {
  confirmDeleteBucketDialog,
  planBucketDeleteConfirmation,
} from "./bucketDeleteConfirmationState.js";
import {
  deletedBucketPinRemovalRequest,
  pinnedBucketRemovalRequest,
  removePinnedBucketName,
} from "./bucketDeletePinnedState.js";
import { deletedBucketObjectPage } from "./bucketDeleteStatusState.js";
import {
  activeTab,
  bucket,
  connectionId,
  deleteDialog,
  snapshot,
  source,
} from "./bucketDeleteStateTestHelpers.js";

const staleExpectation = {
  kind: "stale",
  bucket: bucket(),
  source,
};

const planCases = [
  {
    label: "no-op for a closed dialog",
    dialog: { kind: "none" } as const,
    tab: activeTab,
    expected: { kind: "noop" },
  },
  {
    label: "no-op until the typed confirmation matches",
    dialog: deleteDialog({ typed: "example" }),
    tab: activeTab,
    expected: { kind: "noop" },
  },
  {
    label: "stale for another active tab",
    dialog: deleteDialog(),
    tab: { ...activeTab, id: "other-tab" as TabId },
    expected: staleExpectation,
  },
  {
    label: "stale without an active tab",
    dialog: deleteDialog(),
    tab: undefined,
    expected: staleExpectation,
  },
  {
    label: "stale for another connection",
    dialog: deleteDialog(),
    tab: { ...activeTab, connectionId: "connection-2" as ConnectionId },
    expected: staleExpectation,
  },
];

describe("bucket delete state", () => {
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

  it("builds delete-bucket confirmation dialogs", () => {
    expect(confirmDeleteBucketDialog(bucket(), source)).toEqual({
      kind: "confirm-delete-bucket",
      bucket: bucket(),
      source,
      typed: "",
    });
  });

  it.each(planCases)("plans $label", ({ dialog, tab, expected }) => {
    expect(planBucketDeleteConfirmation(dialog, tab, snapshot())).toEqual(expected);
  });

  it("plans provider bucket deletions for active remote buckets", () => {
    expect(planBucketDeleteConfirmation(deleteDialog(), activeTab, snapshot())).toEqual({
      kind: "delete-provider",
      bucket: bucket(),
      removePinnedBucket: false,
      source,
    });
    const pinnedVerified = bucket({ manuallyPinned: true });
    expect(
      planBucketDeleteConfirmation(deleteDialog({ bucket: pinnedVerified }), activeTab, snapshot()),
    ).toEqual({
      kind: "delete-provider",
      bucket: pinnedVerified,
      removePinnedBucket: false,
      source,
    });
  });

  it("plans pinned-bucket removal requests from the current snapshot", () => {
    const missingBucket = bucket({
      name: "missing-archive",
      status: "error",
      manuallyPinned: true,
    });
    const dialog = deleteDialog({ bucket: missingBucket, typed: "missing-archive" });

    expect(planBucketDeleteConfirmation(dialog, activeTab, snapshot())).toEqual({
      kind: "remove-pinned",
      bucket: missingBucket,
      removePinnedBucket: true,
      source,
      update: {
        id: connectionId,
        pinnedBuckets: ["example-backups"],
      },
    });
    expect(pinnedBucketRemovalRequest(undefined, source, "missing-archive")).toBeUndefined();
    expect(
      pinnedBucketRemovalRequest(
        snapshot(["unrelated"] satisfies string[]),
        { ...source, connectionId: "missing-connection" as ConnectionId },
        "missing-archive",
      ),
    ).toBeUndefined();
    expect(
      pinnedBucketRemovalRequest(
        {
          config: {
            connections: [
              {
                id: "connection-2" as ConnectionId,
                pinnedBuckets: ["other"],
              },
              {
                id: connectionId,
                pinnedBuckets: ["example-backups", "missing-archive"],
              },
            ],
          },
        } as ReturnType<typeof snapshot>,
        source,
        "missing-archive",
      ),
    ).toEqual({
      id: connectionId,
      pinnedBuckets: ["example-backups"],
    });
    expect(planBucketDeleteConfirmation(dialog, activeTab, undefined)).toEqual({
      kind: "stale",
      bucket: missingBucket,
      source,
    });
  });
});
