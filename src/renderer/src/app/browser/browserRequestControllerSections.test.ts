import { describe, expect, it, vi } from "vitest";
import type { BrowserCleanupActions } from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import { buildBrowserRequestControllerSections } from "./browserRequestControllerSections.js";
import type { BrowserRequestControllerStoreAccess } from "./browserRequestControllerState.js";
import { createRequestGuards } from "../request-guards/requestGuardRunner.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";

describe("browserRequestControllerSections", () => {
  it("projects controller sections without wrapping stable guard and cleanup references", () => {
    const controllerState = testControllerState();
    const guards = createRequestGuards({
      setLoadAllRequest: controllerState.setLoadAllRequest,
      setPageListRequest: controllerState.setPageListRequest,
    });
    const cleanup = testCleanupActions();

    const controller: BrowserRequestController = buildBrowserRequestControllerSections({
      cleanup,
      controllerState,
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
      "state",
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
    expect(controller.focus.setFocusedRowId).toBe(controllerState.setFocusedRowId);
    expect(controller.focus.setSelectedIndexAnchor).toBe(controllerState.setSelectedIndexAnchor);
    expect(controller.loadAll.beginLoadAllRequest).toBe(guards.beginLoadAllRequest);
    expect(controller.pageList.beginPageListRequest).toBe(guards.beginPageListRequest);
    expect(controller.objectDetails.beginObjectDetailsLoad).toBe(cleanup.beginObjectDetailsLoad);
    expect(controller.objectDetails.isCurrentObjectDetailsLoad).toBe(
      cleanup.isCurrentObjectDetailsLoad,
    );
    expect(controller.objectDetails.setObjectDetailsRequest).toBe(
      controllerState.setObjectDetailsRequest,
    );
    expect(controller.state).toBe(controllerState.state);
    expect(controller.objectDetails.nextPreviewRequestId()).toBe("preview-1");
    expect(controller.loadAll.nextLoadAllPageRequestId()).toBe("load-all-2");
  });
});

function testControllerState(): BrowserRequestControllerStoreAccess {
  return {
    setFocusedRowId: vi.fn<BrowserRequestControllerStoreAccess["setFocusedRowId"]>(),
    setLoadAllRequest: vi.fn<BrowserRequestControllerStoreAccess["setLoadAllRequest"]>(),
    setObjectDetailsRequest:
      vi.fn<BrowserRequestControllerStoreAccess["setObjectDetailsRequest"]>(),
    setPageListRequest: vi.fn<BrowserRequestControllerStoreAccess["setPageListRequest"]>(),
    setSelectedIndexAnchor: vi.fn<BrowserRequestControllerStoreAccess["setSelectedIndexAnchor"]>(),
    state: {
      focusedRowId: "row-1",
      loadAllRequest: undefined,
      objectDetailsRequest: undefined,
      pageListRequest: undefined,
      previewRequest: undefined,
      selectedIndexAnchor: 1,
    },
  };
}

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
