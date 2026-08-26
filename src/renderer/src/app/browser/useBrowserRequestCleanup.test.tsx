/* @vitest-environment happy-dom */
import { act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeCommandPalette, openCommandPalette } from "../../state/commandPaletteStore.js";
import { showBucketContextMenu, showContextMenu } from "../../state/contextMenuStore.js";
import { setPreview } from "../../state/objectDetailsStore.js";
import { objectListFocusStore } from "../../state/objectListFocusStore.js";
import { requestLifecycleStore, setPreviewRequest } from "../../state/requestLifecycleStore.js";
import { bucketMenu, objectMenu } from "../../components/menus/contextMenuTestFixtures.js";
import {
  defaultOptions,
  type ControllerOptions,
  renderController,
  resetControllerStores,
} from "./useBrowserRequestControllerTestHelpers.js";

describe("useBrowserRequestController cleanup actions", () => {
  afterEach(resetControllerStores);

  it("clears browser selection state and invalidates stale detail requests", () => {
    const setInspector = vi.fn<ControllerOptions["setInspector"]>();
    const setPreview = vi.fn<ControllerOptions["setPreview"]>();
    const closeContextMenus = vi.fn<() => void>();
    const { result } = renderController({ closeContextMenus, setInspector, setPreview });

    let pageList: ReturnType<typeof result.current.pageList.beginPageListRequest>;
    let loadAll: ReturnType<typeof result.current.loadAll.beginLoadAllRequest>;
    let objectDetails: ReturnType<typeof result.current.objectDetails.beginObjectDetailsLoad>;
    act(() => {
      pageList = result.current.pageList.beginPageListRequest("refresh");
      loadAll = result.current.loadAll.beginLoadAllRequest(1);
      objectDetails = result.current.objectDetails.beginObjectDetailsLoad();
      result.current.focus.setFocusedRowId("row-1");
      result.current.focus.setSelectionAnchorRowId("row-1");
      result.current.loadAll.setLoadAllPageRequest(loadAll, "load-all-1", 1);
    });
    setInspector.mockClear();
    setPreview.mockClear();

    act(() => {
      result.current.cleanup.clearBrowserSelection();
    });

    expect(objectListFocusStore.state.focusedRowId).toBeUndefined();
    expect(objectListFocusStore.state.navigationRowId).toBeUndefined();
    expect(objectListFocusStore.state.selectionAnchorRowId).toBeUndefined();
    expect(requestLifecycleStore.state.pageListRequest).toBeUndefined();
    expect(requestLifecycleStore.state.loadAllRequest).toBeUndefined();
    expect(result.current.pageList.isCurrentPageListRequest(pageList!)).toBe(false);
    expect(result.current.loadAll.isCurrentLoadAllRequest(loadAll!)).toBe(false);
    expect(result.current.objectDetails.isCurrentObjectDetailsLoad(objectDetails!)).toBe(false);
    expect(setInspector).toHaveBeenCalledWith(undefined);
    expect(setPreview).toHaveBeenCalledWith(undefined);
    expect(closeContextMenus).toHaveBeenCalledOnce();
  });

  it("ignores history mouse navigation while modal or overlay surfaces are active", () => {
    const { result, rerender } = renderController();

    expect(result.current.cleanup.shouldIgnoreHistoryMouseNavigation()).toBe(false);

    rerender({ ...defaultOptions(), dialogOpen: () => true });
    expect(result.current.cleanup.shouldIgnoreHistoryMouseNavigation()).toBe(true);
    rerender(defaultOptions());

    act(() => {
      openCommandPalette();
    });
    expect(result.current.cleanup.shouldIgnoreHistoryMouseNavigation()).toBe(true);
    act(() => {
      closeCommandPalette();
    });

    act(() => {
      setPreview({ bytesFetched: 12, kind: "text", text: "ok", title: "logs/app.log" });
    });
    expect(result.current.cleanup.shouldIgnoreHistoryMouseNavigation()).toBe(true);
    act(() => {
      setPreview(undefined);
    });

    act(() => {
      showContextMenu(objectMenu());
    });
    expect(result.current.cleanup.shouldIgnoreHistoryMouseNavigation()).toBe(true);

    act(() => {
      showBucketContextMenu(bucketMenu());
    });
    expect(result.current.cleanup.shouldIgnoreHistoryMouseNavigation()).toBe(true);

    act(() => {
      setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });
    });

    expect(result.current.cleanup.shouldIgnoreHistoryMouseNavigation()).toBe(true);
  });
});
