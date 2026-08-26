import { describe, expect, it, vi } from "vitest";
import type { BrowserCleanupActions } from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import {
  setFocusedRowId,
  setNavigationRowId,
  setSelectedIndexAnchor,
  setSelectionAnchorRowId,
} from "../../state/objectListFocusStore.js";
import {
  setLoadAllRequest,
  setObjectDetailsRequest,
  setPageListRequest,
} from "../../state/requestLifecycleStore.js";
import { buildBrowserRequestControllerSections } from "./browserRequestControllerSections.js";
import { createRequestGuards } from "../request-guards/requestGuardRunner.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";

describe("browserRequestControllerSections", () => {
  it("projects controller sections without wrapping stable guard, store and cleanup references", () => {
    const guards = createRequestGuards({ setLoadAllRequest, setPageListRequest });
    const cleanup = testCleanupActions();

    const controller: BrowserRequestController = buildBrowserRequestControllerSections({
      cleanup,
      guards,
    });

    expect(Object.keys(controller)).toEqual([
      "bucketList",
      "cleanup",
      "directJump",
      "focus",
      "loadAll",
      "objectDetails",
      "pageList",
      "tabActivation",
    ]);
    expect(Object.keys(controller.loadAll)).toEqual([
      "beginLoadAllRequest",
      "cancelLoadAllRequest",
      "finishLoadAllRequest",
      "invalidateLoadAllRequest",
      "isCurrentLoadAllRequest",
      "nextLoadAllPageRequestId",
      "setLoadAllPageRequest",
    ]);
    expect(Object.keys(controller.objectDetails)).toEqual([
      "beginObjectDetailsLoad",
      "isCurrentObjectDetailsLoad",
      "nextPreviewRequestId",
      "setObjectDetailsRequest",
    ]);
    expect(Object.keys(controller.pageList)).toEqual([
      "beginPageListRequest",
      "cancelPageListRequest",
      "finishPageListRequest",
      "invalidatePageListRequest",
      "isCurrentPageListRequest",
      "isPrefetchContinuationActive",
      "setPrefetchContinuation",
    ]);
    expect(controller.cleanup).toBe(cleanup);
    expect(controller.focus.setFocusedRowId).toBe(setFocusedRowId);
    expect(controller.focus.setNavigationRowId).toBe(setNavigationRowId);
    expect(controller.focus.setSelectedIndexAnchor).toBe(setSelectedIndexAnchor);
    expect(controller.focus.setSelectionAnchorRowId).toBe(setSelectionAnchorRowId);
    expect(controller.loadAll.beginLoadAllRequest).toBe(guards.beginLoadAllRequest);
    expect(controller.pageList.beginPageListRequest).toBe(guards.beginPageListRequest);
    expect(controller.objectDetails.beginObjectDetailsLoad).toBe(cleanup.beginObjectDetailsLoad);
    expect(controller.objectDetails.isCurrentObjectDetailsLoad).toBe(
      cleanup.isCurrentObjectDetailsLoad,
    );
    expect(controller.objectDetails.setObjectDetailsRequest).toBe(setObjectDetailsRequest);
    expect(controller.objectDetails.nextPreviewRequestId()).toBe("preview-1");
    expect(controller.loadAll.nextLoadAllPageRequestId()).toBe("load-all-2");
  });
});

function testCleanupActions(): BrowserCleanupActions {
  return {
    beginObjectDetailsLoad: vi.fn<() => number>(() => 1),
    clearBrowserSelection: vi.fn<() => void>(),
    clearInspectorDetails: vi.fn<() => void>(),
    clearPreview: vi.fn<() => void>(),
    isCurrentObjectDetailsLoad: vi.fn<(requestId: number) => boolean>(() => true),
    isPreviewOverlayOpen: vi.fn<() => boolean>(() => false),
    shouldIgnoreHistoryMouseNavigation: vi.fn<() => boolean>(() => false),
  };
}
