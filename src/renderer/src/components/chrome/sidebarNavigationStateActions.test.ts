import { describe, expect, it, vi } from "vitest";
import { createSidebarNavigationStateActions } from "./sidebarNavigationStateActions.js";
import type { FocusUpdater } from "./sidebarNavigationTypes.js";

describe("sidebarNavigationStateActions", () => {
  it("clears transient sidebar navigation UI state", () => {
    const harness = createStateHarness();

    harness.actions.clearSidebarNavigationState();

    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.preview).toBeUndefined();
    expect(harness.focusedRowId).toBeUndefined();
    expect(harness.navigationRowId).toBeUndefined();
    expect(harness.selectedIndexAnchor).toBeUndefined();
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
  });
});

function createStateHarness() {
  let preview: unknown = { bytes: 12 };
  let focusedRowId: string | undefined = "object:api/schema.json";
  let navigationRowId: string | undefined = focusedRowId;
  let selectedIndexAnchor: number | undefined = 1;
  const cleanupActions = {
    clearInspectorDetails: vi.fn<() => void>(),
  };
  const focusActions = {
    setFocusedRowId: vi.fn<(update: FocusUpdater<string>) => void>((update) => {
      focusedRowId = typeof update === "function" ? update(focusedRowId) : update;
    }),
    setNavigationRowId: vi.fn<(update: FocusUpdater<string>) => void>((update) => {
      navigationRowId = typeof update === "function" ? update(navigationRowId) : update;
    }),
    setSelectedIndexAnchor: vi.fn<(update: FocusUpdater<number>) => void>((update) => {
      selectedIndexAnchor = typeof update === "function" ? update(selectedIndexAnchor) : update;
    }),
  };
  const closeContextMenus = vi.fn<() => void>();
  const setPreview = vi.fn<(update: unknown) => void>((update) => {
    preview = update;
  });
  const actions = createSidebarNavigationStateActions({
    cleanupActions,
    closeContextMenus,
    directJumpRequests: { invalidateDirectJumpRequest: vi.fn<() => void>() },
    focusActions,
    invalidateBucketListRequest: vi.fn<() => void>(),
    loadAllRequests: { invalidateLoadAllRequest: vi.fn<() => void>() },
    pageListRequests: { invalidatePageListRequest: vi.fn<() => void>() },
    setPreview,
  });

  return {
    actions,
    cleanupActions,
    closeContextMenus,
    get focusedRowId() {
      return focusedRowId;
    },
    get navigationRowId() {
      return navigationRowId;
    },
    get preview() {
      return preview;
    },
    get selectedIndexAnchor() {
      return selectedIndexAnchor;
    },
  };
}
