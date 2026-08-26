import { describe, expect, it, vi } from "vitest";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import { INITIAL_OBJECT_PAGE_STATE } from "../../state/objectPageStore.js";
import {
  STALE_TAB_ACTIVATION_STATUS,
  STALE_TAB_LIFECYCLE_STATUS,
} from "./tabLifecycleActionTypes.js";
import { completeTabActivation } from "./tabLifecycleActivationCompletion.js";
import {
  runTabActivation,
  type TabLifecycleActivationRunnerOptions,
} from "./tabLifecycleActivationRunner.js";
import {
  activatingTabObjectPageState,
  activatedTabShellObjectPageState,
  activateTabFailureStatus,
  isStaleActivationResponse,
  staleTabActivationObjectPageState,
} from "./tabLifecycleActivationState.js";
import { completeActiveTabClose } from "./tabLifecycleCloseRunner.js";
import { tabLifecycleCloseContext } from "./tabLifecycleCloseRunner.js";
import {
  closedActiveTabObjectPageState,
  closeTabFailureStatus,
  isStaleCloseResponse,
  staleTabLifecycleObjectPageState,
} from "./tabLifecycleCloseState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const row: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

describe("tab lifecycle failure statuses", () => {
  it.each([
    {
      expected: "Activate tab failed: State store unavailable.",
      format: activateTabFailureStatus,
      name: "activation",
    },
    {
      expected: "Close tab failed: State store unavailable.",
      format: closeTabFailureStatus,
      name: "close",
    },
  ])("formats $name failures for object-page status", ({ expected, format }) => {
    expect(format(new Error("State store unavailable."))).toBe(expected);
  });
});

describe("tabLifecycleActivationState", () => {
  it("detects stale activation responses from source and returned state", () => {
    const target = tab({ bucket: "example-backups" });
    const source = {
      tabId: target.id,
      connectionId,
      bucket: "example-backups",
      prefix: "",
    };

    expect(
      isStaleActivationResponse({
        activeTab: tab({ bucket: "example-backups" }),
        source,
        state: appState(target),
        target,
      }),
    ).toBe(false);
    expect(
      isStaleActivationResponse({
        activeTab: tab({ bucket: "logs" }),
        source,
        state: appState(target),
        target,
      }),
    ).toBe(true);
    expect(
      isStaleActivationResponse({
        activeTab: tab({ bucket: "example-backups" }),
        source,
        state: appState(tab({ bucket: "logs" })),
        target,
      }),
    ).toBe(true);
  });

  it("accepts the target snapshot arriving before the activation promise settles", () => {
    const sourceTab = tab({
      bucket: undefined,
      connectionId: undefined,
      id: "tab-source" as TabId,
    });
    const target = tab({ id: "tab-target" as TabId });

    expect(
      isStaleActivationResponse({
        activeTab: target,
        source: {
          tabId: sourceTab.id,
          connectionId: sourceTab.connectionId,
          bucket: sourceTab.bucket,
          prefix: sourceTab.prefix,
        },
        state: appState(target),
        target,
      }),
    ).toBe(false);
  });

  it("builds stale and activated shell object-page states", () => {
    const current = {
      ...INITIAL_OBJECT_PAGE_STATE,
      loading: true,
      rows: [row],
      status: "Activating tab.",
    };

    expect(staleTabActivationObjectPageState(current)).toEqual({
      ...current,
      loading: false,
      status: STALE_TAB_ACTIVATION_STATUS,
    });
    expect(activatingTabObjectPageState()).toEqual({
      fullyLoaded: false,
      isTruncated: false,
      loading: true,
      rows: [],
      status: "Loading prefix.",
    });
    expect(activatedTabShellObjectPageState(tab({ connectionId: undefined })).status).toBe(
      "Choose a connection.",
    );
    expect(activatedTabShellObjectPageState(tab({ bucket: undefined })).status).toBe(
      "Choose a bucket.",
    );
    expect(activatedTabShellObjectPageState(tab({ bucket: "example-backups" })).status).toBe(
      "Refresh to load.",
    );
  });
});

describe("tabLifecycleCloseState", () => {
  it("accepts the original tab and the response successor while rejecting unrelated changes", () => {
    const activeBeforeClose = tab({ bucket: "example-backups" });
    const responseSuccessor = tab({ id: "tab-successor" as TabId, bucket: "logs" });
    const source = {
      tabId: activeBeforeClose.id,
      connectionId,
      bucket: "example-backups",
      prefix: "",
    };

    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ bucket: "example-backups" }),
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(false);
    expect(
      isStaleCloseResponse({
        activeAfterClose: responseSuccessor,
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(false);
    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ id: "tab-unrelated" as TabId, bucket: "logs" }),
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(true);
    expect(
      isStaleCloseResponse({
        activeAfterClose: { ...responseSuccessor, prefix: "newer/" },
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(true);
    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ bucket: "logs" }),
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(true);
    expect(
      isStaleCloseResponse({
        activeAfterClose: undefined,
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source: undefined,
      }),
    ).toBe(false);
  });

  it("detects stale inactive close responses when the active tab changed", () => {
    const activeBeforeClose = tab({ id: "tab-active" as TabId });

    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ id: activeBeforeClose.id }),
        activeBeforeClose,
        closingActiveTab: false,
      }),
    ).toBe(false);
    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ id: "tab-next" as TabId }),
        activeBeforeClose,
        closingActiveTab: false,
      }),
    ).toBe(true);
  });

  it("builds stale and closed-active object-page states", () => {
    const current = {
      ...INITIAL_OBJECT_PAGE_STATE,
      loading: true,
      rows: [row],
      status: "Closing tab.",
    };

    expect(staleTabLifecycleObjectPageState(current)).toEqual({
      ...current,
      loading: false,
      status: STALE_TAB_LIFECYCLE_STATUS,
    });
    expect(closedActiveTabObjectPageState(undefined)).toEqual({
      fullyLoaded: false,
      isTruncated: false,
      loading: false,
      rows: [],
      status: "Choose a connection.",
    });
    expect(closedActiveTabObjectPageState(tab({ bucket: undefined })).status).toBe(
      "Choose a bucket.",
    );
    expect(closedActiveTabObjectPageState(tab({ bucket: "example-backups" })).status).toBe(
      "Refresh to load.",
    );
  });
});

describe("tabLifecycleCloseContext", () => {
  const activeTabToClose = tab({ id: "tab-active" as TabId, bucket: "example-backups" });
  const inactiveTabToClose = tab({ id: "tab-inactive" as TabId });

  it.each([
    {
      activeBeforeClose: activeTabToClose,
      expected: {
        activeBeforeClose: activeTabToClose,
        closingActiveTab: true,
        source: {
          tabId: activeTabToClose.id,
          connectionId,
          bucket: "example-backups",
          prefix: "",
        },
      },
      name: "captures the active tab source when closing the active tab",
      tabToClose: activeTabToClose,
    },
    {
      activeBeforeClose: activeTabToClose,
      expected: {
        activeBeforeClose: activeTabToClose,
        closingActiveTab: false,
        source: undefined,
      },
      name: "does not capture a source when closing an inactive tab",
      tabToClose: inactiveTabToClose,
    },
    {
      activeBeforeClose: undefined,
      expected: {
        activeBeforeClose: undefined,
        closingActiveTab: false,
        source: undefined,
      },
      name: "treats missing active state as an inactive close",
      tabToClose: inactiveTabToClose,
    },
  ])("$name", ({ activeBeforeClose, expected, tabToClose }) => {
    expect(tabLifecycleCloseContext(tabToClose, activeBeforeClose)).toEqual(expected);
  });
});

describe("tab lifecycle completion shells", () => {
  it.each([
    {
      closeContextMenusCalls: 1,
      completeEmptyShell: async (options: TabLifecycleActivationRunnerOptions) => {
        await completeTabActivation(tab({ connectionId: undefined }), options);
      },
      name: "tab activation",
    },
    {
      closeContextMenusCalls: 0,
      completeEmptyShell: async (options: TabLifecycleActivationRunnerOptions) => {
        await completeActiveTabClose(undefined, options);
      },
      name: "active tab close",
    },
  ])(
    "$name clears detail state and resets to the empty shell without a connection",
    async ({ closeContextMenusCalls, completeEmptyShell }) => {
      const options = createLifecycleOptions();

      await completeEmptyShell(options);

      expect(options.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
      expect(options.setPreview).toHaveBeenCalledWith(undefined);
      expect(options.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
      expect(options.focusActions.setFocusedRowId).toHaveBeenCalledWith(undefined);
      expect(options.closeContextMenus).toHaveBeenCalledTimes(closeContextMenusCalls);
      expect(options.setBuckets).toHaveBeenCalledWith([]);
      expect(options.loadBuckets).not.toHaveBeenCalled();
      expect(options.refreshPrefix).not.toHaveBeenCalled();
      expect(options.setObjectPage).toHaveBeenCalledWith({
        fullyLoaded: false,
        isTruncated: false,
        loading: false,
        rows: [],
        status: "Choose a connection.",
      });
    },
  );

  it.each([
    {
      completeConnectionShell: async (options: TabLifecycleActivationRunnerOptions) => {
        await completeTabActivation(tab({ bucket: undefined }), options);
      },
      name: "tab activation",
    },
    {
      completeConnectionShell: async (options: TabLifecycleActivationRunnerOptions) => {
        await completeActiveTabClose(tab({ bucket: undefined }), options);
      },
      name: "active tab close",
    },
  ])(
    "$name loads buckets and shows a connection shell when the target has no bucket",
    async ({ completeConnectionShell }) => {
      const options = createLifecycleOptions();

      await completeConnectionShell(options);

      expect(options.loadBuckets).toHaveBeenCalledWith(connectionId, {
        source: { tabId, connectionId },
      });
      expect(options.setBuckets).not.toHaveBeenCalled();
      expect(options.refreshPrefix).not.toHaveBeenCalled();
      expect(options.setObjectPage).toHaveBeenCalledWith({
        fullyLoaded: false,
        isTruncated: false,
        loading: false,
        rows: [],
        status: "Choose a bucket.",
      });
    },
  );

  it("loads buckets and refreshes the prefix when the activation target has a bucket", async () => {
    const options = createLifecycleOptions();
    const target = tab({ bucket: "example-backups", prefix: "logs/" });

    await completeTabActivation(target, options);

    expect(options.loadBuckets).toHaveBeenCalledWith(connectionId, {
      source: { tabId: target.id, connectionId },
    });
    expect(options.refreshPrefix).toHaveBeenCalledWith(target, {
      restoreSelection: true,
      source: {
        tabId: target.id,
        connectionId,
        bucket: "example-backups",
        prefix: "logs/",
      },
      staleStatus: STALE_TAB_ACTIVATION_STATUS,
    });
    expect(options.setObjectPage).toHaveBeenCalledWith({
      fullyLoaded: false,
      isTruncated: false,
      loading: true,
      rows: [],
      status: "Loading prefix.",
    });
  });

  it("keeps normal refresh selection semantics for tabs loaded in this session", async () => {
    const options = createLifecycleOptions();
    const target = tab({ bucket: "example-backups", loaded: true });

    await completeTabActivation(target, options);

    expect(options.refreshPrefix).toHaveBeenCalledWith(
      target,
      expect.objectContaining({ restoreSelection: false }),
    );
  });

  it("loads buckets and refreshes the prefix when the next closed-active tab has a bucket", async () => {
    const options = createLifecycleOptions();
    const next = tab({ bucket: "example-backups" });

    await completeActiveTabClose(next, options);

    expect(options.loadBuckets).toHaveBeenCalledWith(connectionId, {
      source: { tabId: next.id, connectionId },
    });
    expect(options.refreshPrefix).toHaveBeenCalledWith(next);
    expect(options.setObjectPage).not.toHaveBeenCalled();
  });
});

describe("tabLifecycleActivationRunner", () => {
  it("clears a bucket pending marker before awaiting superseding tab persistence", async () => {
    const persistence = Promise.withResolvers<AppState>();
    const source = tab();
    const target = tab({ id: "tab-2" as TabId, prefix: "archive/" });
    const options = createLifecycleOptions({
      api: {
        closeTab: vi.fn<TabLifecycleActivationRunnerOptions["api"]["closeTab"]>(),
        updateTab: vi.fn<(next: BrowseTabState) => Promise<AppState>>(() => persistence.promise),
      },
      latestActiveTab: vi.fn<() => BrowseTabState | undefined>(() => source),
      tabActivationRequests: {
        beginTabActivationRequest: vi.fn<() => number>(() => 2),
        isCurrentTabActivationRequest: vi.fn<(requestId: number) => boolean>(() => true),
      },
    });

    const activation = runTabActivation(target, options);

    expect(options.setOpeningBucket).toHaveBeenCalledWith(undefined);

    persistence.reject(new Error("Stopped after supersession assertion."));
    await activation;
  });
});

function createLifecycleOptions(
  overrides: Partial<TabLifecycleActivationRunnerOptions> = {},
): TabLifecycleActivationRunnerOptions {
  return {
    api: {
      closeTab: vi.fn<TabLifecycleActivationRunnerOptions["api"]["closeTab"]>(),
      updateTab: vi.fn<(next: BrowseTabState) => Promise<AppState>>(async (next) => appState(next)),
    },
    applySnapshot: vi.fn<TabLifecycleActivationRunnerOptions["applySnapshot"]>(),
    cleanupActions: {
      clearBrowserSelection: vi.fn<() => void>(),
      clearInspectorDetails: vi.fn<() => void>(),
    },
    closeContextMenus: vi.fn<TabLifecycleActivationRunnerOptions["closeContextMenus"]>(),
    focusActions: {
      setFocusedRowId:
        vi.fn<TabLifecycleActivationRunnerOptions["focusActions"]["setFocusedRowId"]>(),
      setNavigationRowId:
        vi.fn<TabLifecycleActivationRunnerOptions["focusActions"]["setNavigationRowId"]>(),
      setSelectedIndexAnchor:
        vi.fn<TabLifecycleActivationRunnerOptions["focusActions"]["setSelectedIndexAnchor"]>(),
    },
    invalidateBucketListRequest:
      vi.fn<TabLifecycleActivationRunnerOptions["invalidateBucketListRequest"]>(),
    latestActiveTab: vi.fn<() => BrowseTabState | undefined>(() => tab()),
    latestSnapshot: vi.fn<TabLifecycleActivationRunnerOptions["latestSnapshot"]>(() => undefined),
    loadBuckets: vi.fn<TabLifecycleActivationRunnerOptions["loadBuckets"]>(async () => undefined),
    refreshPrefix: vi.fn<TabLifecycleActivationRunnerOptions["refreshPrefix"]>(
      async () => undefined,
    ),
    setBuckets: vi.fn<TabLifecycleActivationRunnerOptions["setBuckets"]>(),
    setObjectPage: vi.fn<TabLifecycleActivationRunnerOptions["setObjectPage"]>(),
    setOpeningBucket: vi.fn<TabLifecycleActivationRunnerOptions["setOpeningBucket"]>(),
    setPreview: vi.fn<TabLifecycleActivationRunnerOptions["setPreview"]>(),
    tabActivationRequests: {
      beginTabActivationRequest: vi.fn<() => number>(() => 1),
      isCurrentTabActivationRequest: vi.fn<(requestId: number) => boolean>(() => true),
    },
    ...overrides,
  };
}

function appState(activeTab: BrowseTabState): AppState {
  return {
    activeTabId: activeTab.id,
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: false,
      transferDrawerOpen: false,
    },
    recentReports: [],
    schemaVersion: 1,
    tabs: [activeTab],
  };
}

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId,
    filterText: "",
    id: tabId,
    loaded: false,
    prefix: "",
    selectedKeys: [],
    ...patch,
  };
}
