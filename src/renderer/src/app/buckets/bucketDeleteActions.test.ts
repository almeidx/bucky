import { describe, expect, it, vi } from "vitest";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  NormalizedError,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import { type BucketDeleteApi, createHarness } from "./bucketDeleteActionsHarness.js";
import {
  bucket,
  connectionId,
  deleteDialog,
  snapshot,
  source,
  tab,
} from "./bucketDeleteActionsTestFixtures.js";
import { completeBucketDeleteOperation } from "./bucketDeleteCompletionActions.js";
import {
  executeBucketDeleteOperation,
  type ConfirmedBucketDeletePlan,
} from "./bucketDeleteOperationActions.js";
import type { BucketDeleteStaleConfirmationActions } from "./bucketDeleteStaleConfirmationActions.js";
import {
  activeBucketClearFailureStatus,
  deleteBucketFailureStatus,
  deletedBucketStatus,
} from "./bucketDeleteStatusState.js";

const notEmptyFailure =
  "Delete bucket failed: Bucket is not empty. Remove all objects, object versions, and delete markers, then retry.";

function failingDeleteBucket(error: unknown): BucketDeleteApi["deleteBucket"] {
  return vi.fn<BucketDeleteApi["deleteBucket"]>(async () => {
    throw error;
  });
}

function providerDeletePlan(
  bucketOverrides: Partial<BucketSummary> = {},
): ConfirmedBucketDeletePlan {
  return {
    kind: "delete-provider",
    bucket: bucket(bucketOverrides),
    removePinnedBucket: false,
    source,
  };
}

function staleConfirmationActions(
  closeStaleDeleteBucketDialog = vi.fn<() => boolean>(() => false),
): BucketDeleteStaleConfirmationActions {
  return {
    closeDeleteBucketDialogAsStale: vi.fn<() => void>(),
    closeStaleDeleteBucketDialog,
  };
}

function snapshotWithTabs(tabs: BrowseTabState[], activeTabId?: TabId): RendererSnapshot {
  const base = snapshot(["example-backups"]);
  return { ...base, state: { ...base.state, activeTabId: activeTabId ?? tabs[0]?.id, tabs } };
}

describe("bucketDeleteActions", () => {
  it("opens delete confirmations for bucket/source pairs", () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    harness.actions.requestDeleteBucket(bucket(), source);

    expect(harness.dialog).toEqual({
      kind: "confirm-delete-bucket",
      bucket: bucket(),
      source,
      typed: "",
    });
  });

  it("does not confirm when the dialog is not ready", async () => {
    const noDialog = createHarness({ dialog: { kind: "none" } });
    const mistyped = createHarness({
      dialog: deleteDialog({ typed: "example" }),
    });

    await noDialog.actions.confirmDeleteBucket();
    await mistyped.actions.confirmDeleteBucket();

    expect(noDialog.api.deleteBucket).not.toHaveBeenCalled();
    expect(mistyped.api.deleteBucket).not.toHaveBeenCalled();
  });

  it("deletes inactive buckets without clearing the active tab", async () => {
    const harness = createHarness({
      dialog: deleteDialog({ bucket: bucket({ name: "logs" }), typed: "logs" }),
      buckets: [bucket(), bucket({ name: "logs" })],
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).toHaveBeenCalledWith(connectionId, "logs");
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.buckets).toEqual([bucket()]);
    expect(harness.bucketListNotice).toBeUndefined();
    expect(harness.page.status).toBe("Deleted bucket logs.");
  });

  it("clears active deleted buckets and browser detail state", async () => {
    const harness = createHarness({
      dialog: deleteDialog(),
      buckets: [bucket()],
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(harness.api.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: undefined,
        prefix: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
      }),
    );
    expect(harness.applySnapshot).toHaveBeenCalledOnce();
    expect(harness.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(harness.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(harness.page).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Deleted bucket example-backups. Choose a bucket.",
      fullyLoaded: false,
    });
  });

  it("removes missing pinned buckets from connection config instead of provider delete", async () => {
    const nextSnapshot = snapshot(["example-backups"]);
    const harness = createHarness({
      api: {
        updateConnection: vi.fn<BucketDeleteApi["updateConnection"]>(async () => nextSnapshot),
      },
      dialog: deleteDialog({
        bucket: bucket({ name: "missing-archive", status: "error", manuallyPinned: true }),
        typed: "missing-archive",
      }),
      snapshot: snapshot(["example-backups", "missing-archive"]),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).not.toHaveBeenCalled();
    expect(harness.api.updateConnection).toHaveBeenCalledWith({
      id: connectionId,
      pinnedBuckets: ["example-backups"],
    });
    expect(harness.applyConfigSnapshot).toHaveBeenCalledWith(nextSnapshot);
    expect(harness.page.status).toBe("Removed pinned bucket missing-archive.");
  });

  it("closes stale confirmations without invoking provider calls", async () => {
    const harness = createHarness({
      activeTab: tab({ id: "other-tab" as TabId }),
      dialog: deleteDialog(),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Bucket context changed. Open the bucket menu again to continue.",
    );
  });

  it("keeps active provider failures retryable", async () => {
    const harness = createHarness({
      api: { deleteBucket: failingDeleteBucket(new Error("Bucket is not empty.")) },
      dialog: deleteDialog(),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.dialog).toEqual({ ...deleteDialog(), error: notEmptyFailure });
    expect(harness.page.status).toBe("Loaded configs.");
  });

  it("reports active tab cleanup failures after deleting the bucket", async () => {
    const harness = createHarness({
      api: {
        updateTab: vi.fn<BucketDeleteApi["updateTab"]>(async () => {
          throw new Error("State store unavailable.");
        }),
      },
      dialog: deleteDialog(),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).toHaveBeenCalledOnce();
    expect(harness.page.status).toContain("local cleanup is incomplete");
    expect(harness.page.status).toContain("The remote deletion succeeded");
    expect(harness.clearInspectorDetails).toHaveBeenCalledOnce();
  });

  it("reports active tab cleanup failures after removing an active pinned bucket", async () => {
    const pinnedTab = tab({ bucket: "missing-archive", loaded: false });
    const pinnedSnapshot = snapshot(["example-backups", "missing-archive"]);
    const harness = createHarness({
      activeTab: pinnedTab,
      api: {
        updateTab: vi.fn<BucketDeleteApi["updateTab"]>(async () => {
          throw new Error("State store unavailable.");
        }),
      },
      dialog: deleteDialog({
        bucket: bucket({ name: "missing-archive", status: "error", manuallyPinned: true }),
        typed: "missing-archive",
      }),
      snapshot: {
        ...pinnedSnapshot,
        state: { ...pinnedSnapshot.state, tabs: [pinnedTab] },
      },
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).not.toHaveBeenCalled();
    expect(harness.api.updateConnection).toHaveBeenCalledOnce();
    expect(harness.page.status).toContain("local cleanup is incomplete");
    expect(harness.page.status).toContain("Reopen or repoint the affected saved tabs.");
    expect(harness.clearInspectorDetails).toHaveBeenCalledOnce();
  });

  it("builds user-facing bucket delete statuses", () => {
    expect(deleteBucketFailureStatus(false, "Bucket is not empty.")).toBe(
      "Delete bucket failed: Bucket is not empty.",
    );
    expect(deleteBucketFailureStatus(true, "Config store unavailable.")).toBe(
      "Remove pinned bucket failed: Config store unavailable.",
    );
    expect(activeBucketClearFailureStatus(false, "State store unavailable.")).toBe(
      "Bucket deleted, but clearing the active tab failed: State store unavailable.",
    );
    expect(activeBucketClearFailureStatus(true, "State store unavailable.")).toBe(
      "Removed pinned bucket, but clearing the active tab failed: State store unavailable.",
    );
    expect(deletedBucketStatus(false, "example-backups")).toBe("Deleted bucket example-backups.");
    expect(deletedBucketStatus(true, "missing-archive")).toBe(
      "Removed pinned bucket missing-archive.",
    );
  });
});

describe("bucket delete operation actions", () => {
  it("reports provider operation success and active failures", async () => {
    const success = createHarness();

    await expect(
      executeBucketDeleteOperation(
        providerDeletePlan(),
        success.options,
        staleConfirmationActions(),
      ),
    ).resolves.toBe(true);
    expect(success.api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups");

    const failure = createHarness({
      api: { deleteBucket: failingDeleteBucket(new Error("Bucket is not empty.")) },
    });

    await expect(
      executeBucketDeleteOperation(
        providerDeletePlan(),
        failure.options,
        staleConfirmationActions(),
      ),
    ).resolves.toBe(false);
    expect(failure.dialog).toMatchObject({ error: notEmptyFailure });
  });

  it("suppresses retry status when operation failure has become stale", async () => {
    const harness = createHarness({
      api: { deleteBucket: failingDeleteBucket(new Error("Bucket is not empty.")) },
    });
    const staleActions = staleConfirmationActions(vi.fn<() => boolean>(() => true));

    await expect(
      executeBucketDeleteOperation(providerDeletePlan(), harness.options, staleActions),
    ).resolves.toBe(false);

    expect(staleActions.closeStaleDeleteBucketDialog).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual(deleteDialog());
  });

  it("preserves normalized provider recovery guidance", async () => {
    const networkError = {
      category: "network",
      title: "Connection failed",
      message: "The S3 endpoint could not be reached.",
      hint: "Check the endpoint and network, then retry.",
    } satisfies NormalizedError;
    const harness = createHarness({ api: { deleteBucket: failingDeleteBucket(networkError) } });

    await executeBucketDeleteOperation(
      providerDeletePlan(),
      harness.options,
      staleConfirmationActions(),
    );

    expect(harness.dialog).toMatchObject({
      error:
        "Delete bucket failed: The S3 endpoint could not be reached. Check the endpoint and network, then retry.",
    });
  });
});

describe("bucket delete completion actions", () => {
  it("reconciles the verified pin and every matching persisted tab", async () => {
    const matchingInactive = tab({ id: "tab-2" as TabId });
    const otherConnection = tab({
      id: "tab-3" as TabId,
      connectionId: "connection-2" as ConnectionId,
    });
    const harness = createHarness({
      snapshot: snapshotWithTabs([tab(), matchingInactive, otherConnection]),
    });

    await completeBucketDeleteOperation(
      providerDeletePlan({ manuallyPinned: true }),
      harness.options,
    );

    expect(harness.api.updateConnection).toHaveBeenCalledWith({
      id: source.connectionId,
      pinnedBuckets: [],
    });
    expect(harness.applyConfigSnapshot).toHaveBeenCalledOnce();
    expect(harness.api.updateTab).toHaveBeenCalledTimes(2);
    expect(harness.api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({ id: otherConnection.id }),
    );
    expect(harness.applySnapshot).toHaveBeenCalledOnce();
    expect(harness.invalidateBucketListRequest).toHaveBeenCalledOnce();
    expect(harness.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.page.status).toBe("Deleted bucket example-backups. Choose a bucket.");
  });

  it("reports post-delete persistence failures as local recovery, not provider failure", async () => {
    const harness = createHarness({
      api: {
        updateConnection: vi.fn<BucketDeleteApi["updateConnection"]>(async () => {
          throw new Error("Settings are read-only");
        }),
        updateTab: vi.fn<BucketDeleteApi["updateTab"]>(async () => {
          throw new Error("State store is unavailable");
        }),
      },
      snapshot: snapshotWithTabs([tab()]),
    });

    await completeBucketDeleteOperation(
      providerDeletePlan({ manuallyPinned: true }),
      harness.options,
    );

    expect(harness.page.status).toContain("Deleted bucket example-backups");
    expect(harness.page.status).toContain("local cleanup is incomplete");
    expect(harness.page.status).toContain("The remote deletion succeeded");
    expect(harness.page.status).not.toContain("Delete bucket failed");
  });

  it("reconciles saved source tabs without mutating an unrelated active connection", async () => {
    const sourceTab = tab();
    const unrelatedActive = tab({
      id: "tab-other-connection" as TabId,
      connectionId: "connection-2" as ConnectionId,
    });
    const harness = createHarness({
      activeTab: unrelatedActive,
      snapshot: snapshotWithTabs([sourceTab, unrelatedActive], unrelatedActive.id),
    });

    await completeBucketDeleteOperation(
      providerDeletePlan({ manuallyPinned: true }),
      harness.options,
    );

    expect(harness.api.updateTab).toHaveBeenCalledOnce();
    expect(harness.api.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({ id: sourceTab.id, bucket: undefined }),
    );
    expect(harness.setBuckets).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
  });
});
