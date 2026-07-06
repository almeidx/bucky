import { describe, expect, it, vi } from "vitest";
import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import { completeBucketDeleteOperation } from "./bucketDeleteCompletionActions.js";
import type { ConfirmedBucketDeletePlan } from "./bucketDeleteOperationActions.js";
import { bucket, deleteDialog, snapshot, source, tab } from "./bucketDeleteActionsTestFixtures.js";

describe("bucket delete completion actions", () => {
  it("skips snapshot application when active tab changes after updateTab but still cleans up", async () => {
    const harness = completionOptions({
      latestActiveTabAfterUpdate: tab({ id: "other-tab" as BrowseTabState["id"] }),
    });

    await completeBucketDeleteOperation(
      providerDeletePlan(),
      harness.options,
      harness.staleActions,
    );

    expect(harness.options.api.updateTab).toHaveBeenCalledOnce();
    expect(harness.options.applySnapshot).not.toHaveBeenCalled();
    expect(harness.options.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.options.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.options.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.page.status).toBe("Deleted bucket example-backups. Choose a bucket.");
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

function completionOptions({
  latestActiveTabAfterUpdate,
}: {
  latestActiveTabAfterUpdate?: BrowseTabState;
} = {}) {
  let activeTab = tab();
  let page = objectPage();
  const updateTab = vi.fn<BucketDeleteActionsOptions["api"]["updateTab"]>(async (nextTab) => {
    activeTab = latestActiveTabAfterUpdate ?? nextTab;
    return { tabs: [nextTab], activeTabId: nextTab.id } as AppState;
  });
  const options = bucketDeleteOptions({
    activeTab: () => activeTab,
    setObjectPage: vi.fn<(update: ObjectPageUpdater) => void>((update) => {
      page = typeof update === "function" ? update(page) : update;
    }),
    updateTab,
  });
  return {
    options,
    get page() {
      return page;
    },
    staleActions: {
      closeDeleteBucketDialogAsStale: vi.fn<() => void>(),
      closeStaleDeleteBucketDialog: vi.fn<() => boolean>(() => false),
    },
  };
}

function bucketDeleteOptions({
  activeTab,
  setObjectPage,
  updateTab,
}: {
  activeTab: () => BrowseTabState | undefined;
  setObjectPage: BucketDeleteActionsOptions["setObjectPage"];
  updateTab: BucketDeleteActionsOptions["api"]["updateTab"];
}): BucketDeleteActionsOptions {
  return {
    api: {
      deleteBucket: vi.fn<BucketDeleteActionsOptions["api"]["deleteBucket"]>(async () => undefined),
      updateConnection: vi.fn<BucketDeleteActionsOptions["api"]["updateConnection"]>(async () =>
        snapshot(["example-backups"]),
      ),
      updateTab,
    },
    applyConfigSnapshot: vi.fn<BucketDeleteActionsOptions["applyConfigSnapshot"]>(),
    applySnapshot: vi.fn<BucketDeleteActionsOptions["applySnapshot"]>(),
    cleanupActions: { clearInspectorDetails: vi.fn<() => void>() },
    closeContextMenus: vi.fn<() => void>(),
    dialog: deleteDialog(),
    focusActions: {
      setFocusedRowId: vi.fn<(update: string | undefined) => void>(),
      setSelectedIndexAnchor: vi.fn<(update: number | undefined) => void>(),
    },
    latestActiveTab: activeTab,
    latestSnapshot: vi.fn<() => RendererSnapshot | undefined>(() => snapshot(["example-backups"])),
    setBucketListNotice: vi.fn<BucketDeleteActionsOptions["setBucketListNotice"]>(),
    setBuckets: vi.fn<BucketDeleteActionsOptions["setBuckets"]>(),
    setDialog: vi.fn<BucketDeleteActionsOptions["setDialog"]>(),
    setObjectPage,
    setPreview: vi.fn<BucketDeleteActionsOptions["setPreview"]>(),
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
