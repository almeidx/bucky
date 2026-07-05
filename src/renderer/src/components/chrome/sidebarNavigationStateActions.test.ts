import { describe, expect, it, vi } from "vitest";
import { createSidebarNavigationStateActions } from "./sidebarNavigationStateActions.js";
import type { FocusUpdater } from "./sidebarNavigationTypes.js";

describe("sidebarNavigationStateActions", () => {
  it("invalidates content requests without invalidating bucket discovery", () => {
    const harness = createStateHarness();

    harness.actions.invalidateSidebarContentRequests();

    expect(harness.directJumpRequests.invalidateDirectJumpRequest).toHaveBeenCalledOnce();
    expect(harness.pageListRequests.invalidatePageListRequest).toHaveBeenCalledOnce();
    expect(harness.loadAllRequests.invalidateLoadAllRequest).toHaveBeenCalledOnce();
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
  });

  it("invalidates bucket discovery for connection selections", () => {
    const harness = createStateHarness();

    harness.actions.invalidateConnectionSelectionRequests();

    expect(harness.directJumpRequests.invalidateDirectJumpRequest).toHaveBeenCalledOnce();
    expect(harness.pageListRequests.invalidatePageListRequest).toHaveBeenCalledOnce();
    expect(harness.loadAllRequests.invalidateLoadAllRequest).toHaveBeenCalledOnce();
    expect(harness.invalidateBucketListRequest).toHaveBeenCalledOnce();
  });

  it("clears transient sidebar navigation UI state", () => {
    const harness = createStateHarness();

    harness.actions.clearSidebarNavigationState();

    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.preview).toBeUndefined();
    expect(harness.focusedRowId).toBeUndefined();
    expect(harness.selectedIndexAnchor).toBeUndefined();
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
  });
});

function createStateHarness() {
  let preview: unknown = { bytes: 12 };
  let focusedRowId: string | undefined = "object:api/schema.json";
  let selectedIndexAnchor: number | undefined = 1;
  const cleanupActions = {
    clearInspectorDetails: vi.fn<() => void>(),
  };
  const directJumpRequests = {
    invalidateDirectJumpRequest: vi.fn<() => void>(),
  };
  const focusActions = {
    setFocusedRowId: vi.fn<(update: FocusUpdater<string>) => void>((update) => {
      focusedRowId = typeof update === "function" ? update(focusedRowId) : update;
    }),
    setSelectedIndexAnchor: vi.fn<(update: FocusUpdater<number>) => void>((update) => {
      selectedIndexAnchor = typeof update === "function" ? update(selectedIndexAnchor) : update;
    }),
  };
  const loadAllRequests = {
    invalidateLoadAllRequest: vi.fn<() => void>(),
  };
  const pageListRequests = {
    invalidatePageListRequest: vi.fn<() => void>(),
  };
  const closeContextMenus = vi.fn<() => void>();
  const invalidateBucketListRequest = vi.fn<() => void>();
  const setPreview = vi.fn<(update: unknown) => void>((update) => {
    preview = update;
  });
  const actions = createSidebarNavigationStateActions({
    cleanupActions,
    closeContextMenus,
    directJumpRequests,
    focusActions,
    invalidateBucketListRequest,
    loadAllRequests,
    pageListRequests,
    setPreview,
  });

  return {
    actions,
    cleanupActions,
    closeContextMenus,
    directJumpRequests,
    get focusedRowId() {
      return focusedRowId;
    },
    invalidateBucketListRequest,
    loadAllRequests,
    pageListRequests,
    get preview() {
      return preview;
    },
    get selectedIndexAnchor() {
      return selectedIndexAnchor;
    },
  };
}
