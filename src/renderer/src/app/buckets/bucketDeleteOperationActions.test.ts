import { describe, expect, it, vi } from "vitest";
import type { AppState } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import {
  executeBucketDeleteOperation,
  type ConfirmedBucketDeletePlan,
} from "./bucketDeleteOperationActions.js";
import { bucket, connectionId, snapshot, source } from "./bucketDeleteActionsTestFixtures.js";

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
    expect(failure.page.status).toBe("Delete bucket failed: Bucket is not empty.");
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
    expect(harness.page.status).toBe("Loaded.");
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
  let page = objectPage();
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
    setDialog: vi.fn<BucketDeleteActionsOptions["setDialog"]>(),
    setObjectPage: vi.fn<(update: ObjectPageUpdater) => void>((update) => {
      page = typeof update === "function" ? update(page) : update;
    }),
  };
  return {
    options,
    get page() {
      return page;
    },
    staleActions: {
      closeDeleteBucketDialogAsStale: vi.fn<() => void>(),
      closeStaleDeleteBucketDialog,
    },
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Loaded.",
    fullyLoaded: true,
  };
}
