import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../shared/types.js";
import {
  confirmDeleteBucketDialog,
  pinnedBucketRemovalRequest,
  planBucketDeleteConfirmation,
} from "./bucketDeleteState.js";
import {
  activeTab,
  bucket,
  connectionId,
  deleteDialog,
  snapshot,
  source,
} from "./bucketDeleteStateTestHelpers.js";

describe("bucket delete confirmation state", () => {
  it("builds delete-bucket confirmation dialogs", () => {
    expect(confirmDeleteBucketDialog(bucket(), source)).toEqual({
      kind: "confirm-delete-bucket",
      bucket: bucket(),
      source,
      typed: "",
    });
  });

  it("plans delete confirmations as no-op until typed confirmation is valid", () => {
    expect(planBucketDeleteConfirmation({ kind: "none" }, activeTab, snapshot())).toEqual({
      kind: "noop",
    });
    expect(
      planBucketDeleteConfirmation(deleteDialog({ typed: "example" }), activeTab, snapshot()),
    ).toEqual({ kind: "noop" });
  });

  it("plans stale confirmations when the source is no longer active", () => {
    expect(
      planBucketDeleteConfirmation(
        deleteDialog(),
        { ...activeTab, id: "other-tab" as TabId },
        snapshot(),
      ),
    ).toEqual({
      kind: "stale",
      bucket: bucket(),
      source,
    });
    expect(planBucketDeleteConfirmation(deleteDialog(), undefined, snapshot())).toEqual({
      kind: "stale",
      bucket: bucket(),
      source,
    });
    expect(
      planBucketDeleteConfirmation(
        deleteDialog(),
        { ...activeTab, connectionId: "connection-2" as ConnectionId },
        snapshot(),
      ),
    ).toEqual({
      kind: "stale",
      bucket: bucket(),
      source,
    });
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
