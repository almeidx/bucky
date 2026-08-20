import { describe, expect, it, vi } from "vitest";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { type UpdateTab, createHarness } from "./sidebarNavigationActionsHarness.js";
import {
  activeTab,
  appState,
  archiveConnectionId,
  tabId,
} from "./sidebarNavigationActionsTestFixtures.js";
import {
  bucketRootTabForSelection,
  connectionShellTabForSelection,
  newBucketRootTab,
} from "./sidebarNavigationTabBuilders.js";

const connectionId = "connection-1" as ConnectionId;
const latestConnectionId = "connection-latest" as ConnectionId;
const initialBuckets = [{ name: "example-backups", status: "verified", manuallyPinned: false }];

type Harness = ReturnType<typeof createHarness>;

interface SelectionVariant {
  acceptedLatestActiveTab(target: string): BrowseTabState;
  completion(harness: Harness): Harness["loadBuckets"] | Harness["refreshPrefix"];
  completionArgs(target: string): unknown[];
  failureStatus: string;
  first: string;
  latest: string;
  matchesTarget(tab: BrowseTabState, target: string): boolean;
  missingTargetState(): AppState;
  name: string;
  pending(harness: Harness): string | undefined;
  pendingPage: Partial<ObjectPageState>;
  select(harness: Harness, target: string): Promise<void>;
  settledState(target: string): AppState;
  settledStatus: string;
  snapshotTarget(snapshot: RendererSnapshot): string | undefined;
  staleLatestActiveTab(): BrowseTabState;
  staleStatus: string;
}

const connectionVariant: SelectionVariant = {
  acceptedLatestActiveTab: (target) => connectionShell(target as ConnectionId),
  completion: (harness) => harness.loadBuckets,
  completionArgs: (target) => [target, { source: { tabId, connectionId: target } }],
  failureStatus: "Connection switch failed: State store unavailable.",
  first: archiveConnectionId,
  latest: latestConnectionId,
  matchesTarget: (tab, target) => tab.connectionId === target,
  missingTargetState: () => appState([activeTab()]),
  name: "connection selection",
  pending: (harness) => harness.switchingConnectionId,
  pendingPage: { loading: false, status: "Ready." },
  select: async (harness, target) => {
    await harness.actions.selectConnection(target as ConnectionId);
  },
  settledState: (target) => appState([connectionShell(target as ConnectionId)]),
  settledStatus: "Choose a bucket.",
  snapshotTarget: (snapshot) => snapshot.state.tabs[0]?.connectionId,
  staleLatestActiveTab: () => activeTab({ prefix: "other/" }),
  staleStatus: "Connection selection changed. Select the connection again to open it.",
};

const bucketVariant: SelectionVariant = {
  acceptedLatestActiveTab: (target) => activeTab({ bucket: target, prefix: "" }),
  completion: (harness) => harness.refreshPrefix,
  completionArgs: (target) => [expect.objectContaining({ bucket: target, prefix: "" })],
  failureStatus:
    "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
  first: "reports",
  latest: "logs",
  matchesTarget: (tab, target) => tab.bucket === target,
  missingTargetState: () => appState([activeTab({ id: "tab-other" as TabId })]),
  name: "bucket selection",
  pending: (harness) => harness.openingBucket?.bucket,
  pendingPage: { loading: true, status: "Opening bucket." },
  select: async (harness, target) => {
    await harness.actions.chooseBucket(target);
  },
  settledState: (target) => appState([activeTab({ bucket: target, prefix: "" })]),
  settledStatus: "Loading prefix.",
  snapshotTarget: (snapshot) => snapshot.state.tabs[0]?.bucket,
  staleLatestActiveTab: () => activeTab({ bucket: "other-bucket" }),
  staleStatus: "Bucket selection changed. Select the bucket again to open it.",
};

const selectionVariants = [connectionVariant, bucketVariant];

// `latestActiveTab` answers with the tab the selection started from until
// `updateTab` resolves, then with wherever the tab ended up.
function tabMovingDuringPersistence(next: BrowseTabState) {
  let current = activeTab();

  return {
    latestActiveTab: () => current,
    updateTab: vi.fn<UpdateTab>(async (nextTab) => {
      current = next;
      return appState([nextTab]);
    }),
  };
}

describe("sidebarNavigationActions", () => {
  it("keeps the current connection and its complete browser state unchanged", async () => {
    const current = activeTab();
    const harness = createHarness({ activeTab: current });

    await harness.actions.selectConnection(current.connectionId!);

    expect(harness.tabActivationRequests.beginTabActivationRequest).not.toHaveBeenCalled();
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
    expect(harness.loadBuckets).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.page.status).toBe("Ready.");
    expect(harness.buckets).toEqual(initialBuckets);
    expect(harness.switchingConnectionId).toBeUndefined();
  });

  it("selects a connection, clears sidebar state, and loads its buckets", async () => {
    const harness = createHarness();

    await harness.actions.selectConnection(archiveConnectionId);

    expect(harness.directJumpRequests.invalidateDirectJumpRequest).toHaveBeenCalledTimes(1);
    expect(harness.pageListRequests.invalidatePageListRequest).toHaveBeenCalledTimes(1);
    expect(harness.loadAllRequests.invalidateLoadAllRequest).toHaveBeenCalledTimes(1);
    expect(harness.invalidateBucketListRequest).toHaveBeenCalledTimes(1);
    expect(harness.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: archiveConnectionId,
        bucket: undefined,
        prefix: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
      }),
    );
    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledTimes(1);
    expect(harness.preview).toBeUndefined();
    expect(harness.selectedIndexAnchor).toBeUndefined();
    expect(harness.focusedRowId).toBeUndefined();
    expect(harness.closeContextMenus).toHaveBeenCalledTimes(1);
    expect(harness.buckets).toEqual([]);
    expect(harness.page.status).toBe("Choose a bucket.");
    expect(harness.switchingConnectionId).toBeUndefined();
    expect(harness.loadBuckets).toHaveBeenCalledWith(archiveConnectionId, {
      source: { tabId, connectionId: archiveConnectionId },
    });
  });
});

describe("sidebarBucketSelectionActions", () => {
  it("chooses a bucket, clears sidebar state, and refreshes the persisted returned tab", async () => {
    const returnedTab = activeTab({
      bucket: "old-bucket",
      prefix: "returned/",
      filterText: "from-returned-state",
    });
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => appState([{ ...returnedTab, bucket: "reports" }])),
    });

    await harness.actions.chooseBucket("reports");

    expect(harness.directJumpRequests.invalidateDirectJumpRequest).toHaveBeenCalledTimes(1);
    expect(harness.tabActivationRequests.beginTabActivationRequest).toHaveBeenCalledTimes(1);
    expect(harness.pageListRequests.invalidatePageListRequest).toHaveBeenCalledTimes(1);
    expect(harness.loadAllRequests.invalidateLoadAllRequest).toHaveBeenCalledTimes(1);
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
    expect(harness.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "reports",
        prefix: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
      }),
    );
    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledTimes(1);
    expect(harness.closeContextMenus).toHaveBeenCalledTimes(1);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "reports",
        prefix: "",
        filterText: "",
        selectedKeys: [],
      }),
    );
    expect(harness.page).toEqual({
      rows: [],
      isTruncated: false,
      loading: true,
      status: "Loading prefix.",
      fullyLoaded: false,
    });
    expect(harness.openingBucket).toBeUndefined();
  });

  it("does not choose buckets without an active bucket-selection source", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.chooseBucket("reports");

    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.directJumpRequests.invalidateDirectJumpRequest).not.toHaveBeenCalled();
    expect(harness.tabActivationRequests.beginTabActivationRequest).not.toHaveBeenCalled();
  });

  it("clears its exact pending target after an external activation supersedes persistence", async () => {
    const persistence = Promise.withResolvers<AppState>();
    const harness = createHarness({ updateTab: vi.fn<UpdateTab>(() => persistence.promise) });

    const selection = harness.actions.chooseBucket("reports");
    expect(harness.openingBucket?.bucket).toBe("reports");
    harness.tabActivationRequests.beginTabActivationRequest();

    persistence.resolve(appState([activeTab({ bucket: "reports", prefix: "" })]));
    await selection;

    expect(harness.openingBucket).toBeUndefined();
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });
});

describe("sidebar selection response handling", () => {
  it.each(selectionVariants)("records $name update failures", async (variant) => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await variant.select(harness, variant.first);

    expect(harness.page.status).toBe(variant.failureStatus);
    expect(harness.page.loading).toBe(false);
    expect(variant.completion(harness)).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(0);
    expect(variant.pending(harness)).toBeUndefined();
  });

  it.each(selectionVariants)("suppresses stale $name responses", async (variant) => {
    // The selection source is captured from the active tab when the action
    // runs, so the tab has to move while `updateTab` is in flight to go stale.
    const harness = createHarness(tabMovingDuringPersistence(variant.staleLatestActiveTab()));

    await variant.select(harness, variant.first);

    expect(harness.page.status).toBe(variant.staleStatus);
    expect(variant.completion(harness)).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(0);
    expect(variant.pending(harness)).toBeUndefined();
  });

  it.each(selectionVariants)(
    "accepts the selected $name target when its snapshot arrives before persistence resolves",
    async (variant) => {
      const harness = createHarness(
        tabMovingDuringPersistence(variant.acceptedLatestActiveTab(variant.first)),
      );

      await variant.select(harness, variant.first);

      expect(harness.appliedSnapshots).toHaveLength(1);
      expect(variant.completion(harness)).toHaveBeenCalledWith(
        ...variant.completionArgs(variant.first),
      );
      expect(harness.page.status).toBe(variant.settledStatus);
      expect(variant.pending(harness)).toBeUndefined();
    },
  );

  it.each(selectionVariants)(
    "suppresses $name responses missing the selected target",
    async (variant) => {
      const harness = createHarness({
        updateTab: vi.fn<UpdateTab>(async () => variant.missingTargetState()),
      });

      await variant.select(harness, variant.first);

      expect(harness.page.status).toBe(variant.staleStatus);
      expect(harness.appliedSnapshots).toHaveLength(0);
      expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
      expect(harness.buckets).toEqual(initialBuckets);
      expect(variant.completion(harness)).not.toHaveBeenCalled();
      expect(variant.pending(harness)).toBeUndefined();
    },
  );

  it.each(selectionVariants)(
    "applies only the latest rapid $name regardless of completion order",
    async (variant) => {
      const first = Promise.withResolvers<AppState>();
      const second = Promise.withResolvers<AppState>();
      const harness = createHarness({
        updateTab: vi.fn<UpdateTab>((tab) =>
          variant.matchesTarget(tab, variant.first) ? first.promise : second.promise,
        ),
      });

      const firstSelection = variant.select(harness, variant.first);
      expect(variant.pending(harness)).toBe(variant.first);
      expect(harness.page).toMatchObject(variant.pendingPage);
      const latestSelection = variant.select(harness, variant.latest);
      expect(variant.pending(harness)).toBe(variant.latest);

      first.resolve(variant.settledState(variant.first));
      await firstSelection;
      expect(harness.appliedSnapshots).toEqual([]);
      expect(variant.completion(harness)).not.toHaveBeenCalled();
      expect(variant.pending(harness)).toBe(variant.latest);

      second.resolve(variant.settledState(variant.latest));
      await latestSelection;

      expect(harness.appliedSnapshots).toHaveLength(1);
      expect(variant.snapshotTarget(harness.appliedSnapshots[0]!)).toBe(variant.latest);
      expect(variant.completion(harness)).toHaveBeenCalledOnce();
      expect(variant.completion(harness)).toHaveBeenCalledWith(
        ...variant.completionArgs(variant.latest),
      );
      expect(variant.pending(harness)).toBeUndefined();
    },
  );

  it.each(selectionVariants)(
    "keeps the latest $name when it completes before the superseded selection",
    async (variant) => {
      const first = Promise.withResolvers<AppState>();
      const second = Promise.withResolvers<AppState>();
      const harness = createHarness({
        updateTab: vi.fn<UpdateTab>((tab) =>
          variant.matchesTarget(tab, variant.first) ? first.promise : second.promise,
        ),
      });

      const firstSelection = variant.select(harness, variant.first);
      const latestSelection = variant.select(harness, variant.latest);
      second.resolve(variant.settledState(variant.latest));
      await latestSelection;

      expect(harness.appliedSnapshots).toHaveLength(1);
      expect(variant.completion(harness)).toHaveBeenCalledWith(
        ...variant.completionArgs(variant.latest),
      );

      first.resolve(variant.settledState(variant.first));
      await firstSelection;

      expect(harness.appliedSnapshots).toHaveLength(1);
      expect(variant.snapshotTarget(harness.appliedSnapshots[0]!)).toBe(variant.latest);
      expect(variant.completion(harness)).toHaveBeenCalledOnce();
      expect(variant.pending(harness)).toBeUndefined();
    },
  );

  it.each(selectionVariants)(
    "ignores a superseded $name failure without replacing the latest status",
    async (variant) => {
      const first = Promise.withResolvers<AppState>();
      const second = Promise.withResolvers<AppState>();
      const harness = createHarness({
        updateTab: vi.fn<UpdateTab>((tab) =>
          variant.matchesTarget(tab, variant.first) ? first.promise : second.promise,
        ),
      });

      const firstSelection = variant.select(harness, variant.first);
      const latestSelection = variant.select(harness, variant.latest);
      first.reject(new Error("Obsolete persistence failure."));
      await firstSelection;

      expect(harness.page.status).toBe(variant.pendingPage.status);
      expect(variant.pending(harness)).toBe(variant.latest);

      second.resolve(variant.settledState(variant.latest));
      await latestSelection;

      expect(harness.page.status).toBe(variant.settledStatus);
      expect(variant.completion(harness)).toHaveBeenCalledWith(
        ...variant.completionArgs(variant.latest),
      );
      expect(variant.pending(harness)).toBeUndefined();
    },
  );
});

describe("sidebarNavigationTabState", () => {
  it("builds connection and bucket selection tabs with browser state reset", () => {
    const currentTab = {
      ...connectionShellTabForSelection(undefined, connectionId),
      bucket: "example-backups",
      prefix: "logs/",
      filterText: "manifest",
      sort: { column: "name", direction: "desc", complete: true } as const,
      selectedKeys: ["logs/manifest.json"],
      selectedRowIds: ["object:logs/manifest.json"],
      loaded: true,
      historyBack: [{ bucket: "example-backups", prefix: "" }],
      historyForward: [{ bucket: "example-backups", prefix: "archive/" }],
    };

    expect(connectionShellTabForSelection(currentTab, archiveConnectionId)).toMatchObject({
      connectionId: archiveConnectionId,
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
    expect(bucketRootTabForSelection(currentTab, "reports")).toMatchObject({
      bucket: "reports",
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    });
    expect(newBucketRootTab(connectionId, "logs")).toMatchObject({
      connectionId,
      bucket: "logs",
      prefix: "",
    });
  });
});

function connectionShell(target: ConnectionId): BrowseTabState {
  return activeTab({
    bucket: undefined,
    connectionId: target,
    filterText: "",
    historyBack: [],
    historyForward: [],
    loaded: false,
    prefix: "",
    selectedKeys: [],
    selectedRowIds: [],
    sort: undefined,
  });
}
