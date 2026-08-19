import { describe, expect, it, vi } from "vitest";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { BucketDeleteActionsOptions } from "./bucketDeleteActionTypes.js";
import { completeBucketDeleteOperation } from "./bucketDeleteCompletionActions.js";
import type { ConfirmedBucketDeletePlan } from "./bucketDeleteOperationActions.js";
import { bucket, deleteDialog, snapshot, source, tab } from "./bucketDeleteActionsTestFixtures.js";

describe("bucket delete completion actions", () => {
  it("reconciles the verified pin and every matching persisted tab", async () => {
    const matchingInactive = tab({ id: "tab-2" as TabId });
    const otherConnection = tab({
      id: "tab-3" as TabId,
      connectionId: "connection-2" as ConnectionId,
    });
    const harness = completionOptions({ tabs: [tab(), matchingInactive, otherConnection] });

    await completeBucketDeleteOperation(providerDeletePlan(), harness.options);

    expect(harness.options.api.updateConnection).toHaveBeenCalledWith({
      id: source.connectionId,
      pinnedBuckets: [],
    });
    expect(harness.options.applyConfigSnapshot).toHaveBeenCalledOnce();
    expect(harness.options.api.updateTab).toHaveBeenCalledTimes(2);
    expect(harness.options.api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({ id: otherConnection.id }),
    );
    expect(harness.options.applySnapshot).toHaveBeenCalledOnce();
    expect(harness.options.invalidateBucketListRequest).toHaveBeenCalledOnce();
    expect(harness.options.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.options.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.options.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.page.status).toBe("Deleted bucket example-backups. Choose a bucket.");
  });

  it("reports post-delete persistence failures as local recovery, not provider failure", async () => {
    const harness = completionOptions({
      updateConnection: vi.fn<BucketDeleteActionsOptions["api"]["updateConnection"]>(async () => {
        throw new Error("Settings are read-only");
      }),
      updateTab: vi.fn<BucketDeleteActionsOptions["api"]["updateTab"]>(async () => {
        throw new Error("State store is unavailable");
      }),
    });

    await completeBucketDeleteOperation(providerDeletePlan(), harness.options);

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
    const harness = completionOptions({
      activeTab: unrelatedActive,
      tabs: [sourceTab, unrelatedActive],
    });

    await completeBucketDeleteOperation(providerDeletePlan(), harness.options);

    expect(harness.options.api.updateTab).toHaveBeenCalledOnce();
    expect(harness.options.api.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({ id: sourceTab.id, bucket: undefined }),
    );
    expect(harness.options.setBuckets).not.toHaveBeenCalled();
    expect(harness.options.setObjectPage).not.toHaveBeenCalled();
    expect(harness.options.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.options.invalidateBucketListRequest).not.toHaveBeenCalled();
  });
});

function providerDeletePlan(): ConfirmedBucketDeletePlan {
  return {
    kind: "delete-provider",
    bucket: bucket({ manuallyPinned: true }),
    removePinnedBucket: false,
    source,
  };
}

function completionOptions({
  activeTab,
  tabs = [tab()],
  updateConnection,
  updateTab,
}: {
  activeTab?: BrowseTabState;
  tabs?: BrowseTabState[];
  updateConnection?: BucketDeleteActionsOptions["api"]["updateConnection"];
  updateTab?: BucketDeleteActionsOptions["api"]["updateTab"];
} = {}) {
  const currentActiveTab = activeTab ?? tabs[0];
  let page = objectPage();
  let persistedTabs = tabs;
  const updateTabImpl =
    updateTab ??
    vi.fn<BucketDeleteActionsOptions["api"]["updateTab"]>(async (nextTab) => {
      persistedTabs = persistedTabs.map((item) => (item.id === nextTab.id ? nextTab : item));
      return { tabs: persistedTabs, activeTabId: currentActiveTab?.id } as AppState;
    });
  const currentSnapshot = {
    ...snapshot(["example-backups"]),
    state: { ...snapshot(["example-backups"]).state, activeTabId: currentActiveTab?.id, tabs },
  };
  const options = bucketDeleteOptions({
    activeTab: () => currentActiveTab,
    currentSnapshot,
    setObjectPage: vi.fn<(update: ObjectPageUpdater) => void>((update) => {
      page = typeof update === "function" ? update(page) : update;
    }),
    updateConnection,
    updateTab: updateTabImpl,
  });
  return {
    options,
    get page() {
      return page;
    },
  };
}

function bucketDeleteOptions({
  activeTab,
  currentSnapshot,
  setObjectPage,
  updateConnection,
  updateTab,
}: {
  activeTab: () => BrowseTabState | undefined;
  currentSnapshot: RendererSnapshot;
  setObjectPage: BucketDeleteActionsOptions["setObjectPage"];
  updateConnection?: BucketDeleteActionsOptions["api"]["updateConnection"];
  updateTab: BucketDeleteActionsOptions["api"]["updateTab"];
}): BucketDeleteActionsOptions {
  return {
    api: {
      deleteBucket: vi.fn<BucketDeleteActionsOptions["api"]["deleteBucket"]>(async () => undefined),
      updateConnection:
        updateConnection ??
        vi.fn<BucketDeleteActionsOptions["api"]["updateConnection"]>(async () => snapshot([])),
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
    invalidateBucketListRequest: vi.fn<() => void>(),
    latestActiveTab: activeTab,
    latestSnapshot: vi.fn<() => RendererSnapshot | undefined>(() => currentSnapshot),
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
