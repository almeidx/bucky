import { describe, expect, it, vi } from "vitest";
import type { AppState, BrowseTabState, TabId } from "../../../../shared/types.js";
import {
  runTabActivation,
  type TabLifecycleActivationRunnerOptions,
} from "./tabLifecycleActivationRunner.js";
import { activeTab } from "./sidebarNavigationActionsTestHelpers.js";

describe("tabLifecycleActivationRunner", () => {
  it("clears a bucket pending marker before awaiting superseding tab persistence", async () => {
    const persistence = Promise.withResolvers<AppState>();
    const source = activeTab();
    const target = activeTab({ id: "tab-2" as TabId, prefix: "archive/" });
    const setOpeningBucket = vi.fn<TabLifecycleActivationRunnerOptions["setOpeningBucket"]>();
    const activation = runTabActivation(target, {
      activeTab: source,
      api: {
        closeTab: vi.fn<TabLifecycleActivationRunnerOptions["api"]["closeTab"]>(),
        updateTab: vi.fn<(tab: BrowseTabState) => Promise<AppState>>(() => persistence.promise),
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
        setSelectedIndexAnchor:
          vi.fn<TabLifecycleActivationRunnerOptions["focusActions"]["setSelectedIndexAnchor"]>(),
      },
      invalidateBucketListRequest:
        vi.fn<TabLifecycleActivationRunnerOptions["invalidateBucketListRequest"]>(),
      latestActiveTab: vi.fn<() => BrowseTabState | undefined>(() => source),
      latestSnapshot: vi.fn<TabLifecycleActivationRunnerOptions["latestSnapshot"]>(() => undefined),
      loadBuckets: vi.fn<TabLifecycleActivationRunnerOptions["loadBuckets"]>(async () => undefined),
      refreshPrefix: vi.fn<TabLifecycleActivationRunnerOptions["refreshPrefix"]>(
        async () => undefined,
      ),
      setBuckets: vi.fn<TabLifecycleActivationRunnerOptions["setBuckets"]>(),
      setObjectPage: vi.fn<TabLifecycleActivationRunnerOptions["setObjectPage"]>(),
      setOpeningBucket,
      setPreview: vi.fn<TabLifecycleActivationRunnerOptions["setPreview"]>(),
      tabActivationRequests: {
        beginTabActivationRequest: vi.fn<() => number>(() => 2),
        isCurrentTabActivationRequest: vi.fn<(requestId: number) => boolean>(() => true),
      },
    });

    expect(setOpeningBucket).toHaveBeenCalledWith(undefined);

    persistence.reject(new Error("Stopped after supersession assertion."));
    await activation;
  });
});
