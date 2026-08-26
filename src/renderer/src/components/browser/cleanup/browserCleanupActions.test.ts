import { describe, expect, it, vi } from "vitest";
import type { HeadObjectDetails, PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import {
  createBrowserCleanupActions,
  type BrowserCleanupActionsOptions,
} from "./browserCleanupActions.js";

describe("browserCleanupActions", () => {
  it("keeps the public cleanup facade wired to split action modules", () => {
    const order: string[] = [];
    const harness = createHarness({ order });

    expect(Object.keys(harness.actions)).toEqual([
      "beginObjectDetailsLoad",
      "clearInspectorDetails",
      "isCurrentObjectDetailsLoad",
      "clearBrowserSelection",
      "clearPreview",
      "isPreviewOverlayOpen",
      "shouldIgnoreHistoryMouseNavigation",
    ]);
    expect(harness.actions.beginObjectDetailsLoad()).toBe(1);
    expect(harness.actions.isCurrentObjectDetailsLoad(1)).toBe(true);
    expect(harness.actions.isPreviewOverlayOpen()).toBe(false);
    expect(harness.actions.shouldIgnoreHistoryMouseNavigation()).toBe(false);

    order.length = 0;
    harness.actions.clearBrowserSelection();

    expect(order).toEqual([
      "invalidateDirectJumpRequest",
      "invalidatePageListRequest",
      "invalidateLoadAllRequest",
      "invalidateObjectDetailsRequest",
      "setInspector",
      "setObjectDetailsRequest",
      "setPreview",
      "setSelectedIndexAnchor",
      "setFocusedRowId",
      "setNavigationRowId",
      "closeContextMenus",
    ]);
    expect(harness.setInspector).toHaveBeenCalledWith(undefined);
    expect(harness.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(harness.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(harness.setNavigationRowId).toHaveBeenCalledWith(undefined);
  });
});

function createHarness(options: Partial<BrowserCleanupActionsOptions> & { order?: string[] } = {}) {
  const order = options.order ?? [];
  const ordered = (name: string) =>
    vi.fn<() => void>(() => {
      order.push(name);
    });
  const setInspector = vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>(() => {
    order.push("setInspector");
  });
  const setPreview = vi.fn<(update: ObjectDetailsUpdater<PreviewResult>) => void>(() => {
    order.push("setPreview");
  });
  const setObjectDetailsRequest = vi.fn<
    (update: RequestUpdater<ObjectDetailsRequestState>) => void
  >(() => {
    order.push("setObjectDetailsRequest");
  });
  const setSelectedIndexAnchor = vi.fn<(index: number | undefined) => void>(() => {
    order.push("setSelectedIndexAnchor");
  });
  const setFocusedRowId = vi.fn<(rowId: string | undefined) => void>(() => {
    order.push("setFocusedRowId");
  });
  const setNavigationRowId = vi.fn<(rowId: string | undefined) => void>(() => {
    order.push("setNavigationRowId");
  });
  const beginObjectDetailsRequest = vi.fn<() => number>(
    options.beginObjectDetailsRequest ?? (() => 1),
  );
  const isCurrentObjectDetailsRequest = vi.fn<(requestId: number) => boolean>(
    options.isCurrentObjectDetailsRequest ?? (() => true),
  );
  const closeContextMenus = options.closeContextMenus ?? ordered("closeContextMenus");
  const invalidateDirectJumpRequest =
    options.invalidateDirectJumpRequest ?? ordered("invalidateDirectJumpRequest");
  const invalidateLoadAllRequest =
    options.invalidateLoadAllRequest ?? ordered("invalidateLoadAllRequest");
  const invalidateObjectDetailsRequest =
    options.invalidateObjectDetailsRequest ?? ordered("invalidateObjectDetailsRequest");
  const invalidatePageListRequest =
    options.invalidatePageListRequest ?? ordered("invalidatePageListRequest");
  const actions = createBrowserCleanupActions({
    beginObjectDetailsRequest,
    bucketContextMenuOpen: options.bucketContextMenuOpen ?? (() => false),
    closeContextMenus,
    contextMenuOpen: options.contextMenuOpen ?? (() => false),
    dialogOpen: options.dialogOpen ?? (() => false),
    invalidateDirectJumpRequest,
    invalidateLoadAllRequest,
    invalidateObjectDetailsRequest,
    invalidatePageListRequest,
    isCurrentObjectDetailsRequest,
    paletteOpen: options.paletteOpen ?? (() => false),
    previewOpen: options.previewOpen ?? (() => false),
    previewPopoverOpen: options.previewPopoverOpen ?? (() => false),
    previewRequestOpen: options.previewRequestOpen ?? (() => false),
    setFocusedRowId: options.setFocusedRowId ?? setFocusedRowId,
    setNavigationRowId: options.setNavigationRowId ?? setNavigationRowId,
    setInspector: options.setInspector ?? setInspector,
    setObjectDetailsRequest: options.setObjectDetailsRequest ?? setObjectDetailsRequest,
    setPreview: options.setPreview ?? setPreview,
    setSelectedIndexAnchor: options.setSelectedIndexAnchor ?? setSelectedIndexAnchor,
  });

  return {
    actions,
    beginObjectDetailsRequest,
    invalidateDirectJumpRequest,
    invalidateLoadAllRequest,
    invalidateObjectDetailsRequest,
    invalidatePageListRequest,
    setFocusedRowId,
    setNavigationRowId,
    setInspector,
    setObjectDetailsRequest,
    setPreview,
    setSelectedIndexAnchor,
  };
}
