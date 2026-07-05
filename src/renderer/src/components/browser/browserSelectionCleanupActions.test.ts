import { describe, expect, it, vi } from "vitest";
import { createBrowserSelectionCleanupActions } from "./browserSelectionCleanupActions.js";

describe("browserSelectionCleanupActions", () => {
  it("clears browser selection with request invalidation and UI cleanup", () => {
    const order: string[] = [];
    const ordered = (name: string) =>
      vi.fn<() => void>(() => {
        order.push(name);
      });
    const setSelectedIndexAnchor = vi.fn<(index: number | undefined) => void>(() => {
      order.push("setSelectedIndexAnchor");
    });
    const setFocusedRowId = vi.fn<(rowId: string | undefined) => void>(() => {
      order.push("setFocusedRowId");
    });

    createBrowserSelectionCleanupActions({
      clearInspectorDetails: ordered("clearInspectorDetails"),
      clearPreview: ordered("clearPreview"),
      closeContextMenus: ordered("closeContextMenus"),
      invalidateDirectJumpRequest: ordered("invalidateDirectJumpRequest"),
      invalidateLoadAllRequest: ordered("invalidateLoadAllRequest"),
      invalidatePageListRequest: ordered("invalidatePageListRequest"),
      setFocusedRowId,
      setSelectedIndexAnchor,
    }).clearBrowserSelection();

    expect(order).toEqual([
      "invalidateDirectJumpRequest",
      "invalidatePageListRequest",
      "invalidateLoadAllRequest",
      "clearInspectorDetails",
      "clearPreview",
      "setSelectedIndexAnchor",
      "setFocusedRowId",
      "closeContextMenus",
    ]);
    expect(setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(setFocusedRowId).toHaveBeenCalledWith(undefined);
  });
});
