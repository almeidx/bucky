import { describe, expect, it, vi } from "vitest";
import type { AppState, NormalizedError } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import {
  executeBucketDeleteOperation,
  type ConfirmedBucketDeletePlan,
} from "./bucketDeleteOperationActions.js";
import {
  bucket,
  connectionId,
  deleteDialog,
  snapshot,
  source,
} from "./bucketDeleteActionsTestFixtures.js";

describe("bucket delete operation actions", () => {
  it("reports provider operation success and active failures", async () => {
    const success = operationOptions();
    const plan = providerDeletePlan();

    await expect(
      executeBucketDeleteOperation(plan, success.options, success.staleActions),
    ).resolves.toBe(true);
    expect(success.options.api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups");

    const failure = operationOptions({
      api: {
        deleteBucket: vi.fn<BucketDeleteActionsOptions["api"]["deleteBucket"]>(async () => {
          throw new Error("Bucket is not empty.");
        }),
      },
    });

    await expect(
      executeBucketDeleteOperation(plan, failure.options, failure.staleActions),
    ).resolves.toBe(false);
    expect(failure.dialog).toMatchObject({
      error:
        "Delete bucket failed: Bucket is not empty. Remove all objects, object versions, and delete markers, then retry.",
    });
  });

  it("suppresses retry status when operation failure has become stale", async () => {
    const harness = operationOptions({
      api: {
        deleteBucket: vi.fn<BucketDeleteActionsOptions["api"]["deleteBucket"]>(async () => {
          throw new Error("Bucket is not empty.");
        }),
      },
      closeStaleDeleteBucketDialog: vi.fn<() => boolean>(() => true),
    });

    await expect(
      executeBucketDeleteOperation(providerDeletePlan(), harness.options, harness.staleActions),
    ).resolves.toBe(false);

    expect(harness.staleActions.closeStaleDeleteBucketDialog).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual(deleteDialog());
  });

  it("preserves normalized provider recovery guidance", async () => {
    const networkError = {
      category: "network",
      title: "Connection failed",
      message: "The S3 endpoint could not be reached.",
      hint: "Check the endpoint and network, then retry.",
    } satisfies NormalizedError;
    const harness = operationOptions({
      api: {
        deleteBucket: vi.fn<BucketDeleteActionsOptions["api"]["deleteBucket"]>(async () => {
          throw networkError;
        }),
      },
    });

    await executeBucketDeleteOperation(providerDeletePlan(), harness.options, harness.staleActions);

    expect(harness.dialog).toMatchObject({
      error:
        "Delete bucket failed: The S3 endpoint could not be reached. Check the endpoint and network, then retry.",
    });
  });
});

function providerDeletePlan(): ConfirmedBucketDeletePlan {
  return {
    kind: "delete-provider",
    bucket: bucket(),
    removePinnedBucket: false,
    source,
  };
}

function operationOptions({
  api = {},
  closeStaleDeleteBucketDialog = vi.fn<() => boolean>(() => false),
}: {
  api?: Partial<BucketDeleteActionsOptions["api"]>;
  closeStaleDeleteBucketDialog?: ReturnType<typeof vi.fn<() => boolean>>;
} = {}) {
  let dialog: DialogState = deleteDialog();
  const options = {
    api: {
      deleteBucket: vi.fn<BucketDeleteActionsOptions["api"]["deleteBucket"]>(async () => undefined),
      updateConnection: vi.fn<BucketDeleteActionsOptions["api"]["updateConnection"]>(async () =>
        snapshot(["example-backups"]),
      ),
      updateTab: vi.fn<BucketDeleteActionsOptions["api"]["updateTab"]>(
        async (nextTab) => ({ tabs: [nextTab], activeTabId: nextTab.id }) as AppState,
      ),
      ...api,
    },
    applyConfigSnapshot: vi.fn<BucketDeleteActionsOptions["applyConfigSnapshot"]>(),
    setDialog: vi.fn<(update: DialogStateUpdater) => void>((update) => {
      dialog = typeof update === "function" ? update(dialog) : update;
    }),
  };
  return {
    options,
    get dialog() {
      return dialog;
    },
    staleActions: {
      closeDeleteBucketDialogAsStale: vi.fn<() => void>(),
      closeStaleDeleteBucketDialog,
    },
  };
}
