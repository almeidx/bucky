import { describe, expect, it } from "vitest";
import {
  closeContextMenus,
  showBucketContextMenu,
  showContextMenu,
  showWorkspaceContextMenu,
} from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { setPreviewRequest } from "../../state/requestLifecycleStore.js";
import { buildCoreBrowserActionsOptions } from "./appControllerCoreBrowserActionInputs.js";
import { appChromeActions, coreOptions } from "./appControllerCoreActionInputsTestHelpers.js";

describe("app controller core browser action input builder", () => {
  it("builds browser inputs from chrome action groups without replacing identities", () => {
    const options = coreOptions();
    const chromeActions = appChromeActions();

    const input = buildCoreBrowserActionsOptions(options, chromeActions);

    expect(Object.keys(input)).toEqual([
      "api",
      "browserRequests",
      "bucketActions",
      "contextMenuActions",
      "refs",
      "regionPromptActions",
      "rowSoftCeilingActions",
      "setters",
      "snapshotActions",
    ]);
    expect(Object.keys(input.bucketActions)).toEqual([
      "invalidateBucketListRequest",
      "loadBuckets",
      "loadBucketsWithVisibleBucket",
      "updateVisibleBucketStatus",
    ]);
    expect(Object.keys(input.contextMenuActions)).toEqual([
      "closeContextMenus",
      "showBucketContextMenu",
      "showContextMenu",
      "showWorkspaceContextMenu",
    ]);
    expect(Object.keys(input.refs)).toEqual(["tableRef"]);
    expect(Object.keys(input.rowSoftCeilingActions)).toEqual([
      "isRowSoftCeilingReached",
      "openRowSoftCeilingDialog",
    ]);
    expect(Object.keys(input.setters)).toEqual([
      "setBuckets",
      "setDialog",
      "setInspector",
      "setObjectPage",
      "setOpeningBucket",
      "setPreview",
      "setPreviewRequest",
      "setSwitchingConnectionId",
    ]);
    expect(Object.keys(input.snapshotActions)).toEqual([
      "applyConfigSnapshot",
      "applySnapshot",
      "applyTabState",
      "latestActiveTab",
      "latestSnapshot",
    ]);
    expect(input.api).toBe(options.api);
    expect(input.browserRequests).toBe(options.browserRequests);
    expect(input.bucketActions.invalidateBucketListRequest).toBe(
      chromeActions.bucketActions.invalidateBucketListRequest,
    );
    expect(input.bucketActions.loadBuckets).toBe(chromeActions.bucketActions.loadBuckets);
    expect(input.bucketActions.loadBucketsWithVisibleBucket).toBe(
      chromeActions.bucketActions.loadBucketsWithVisibleBucket,
    );
    expect(input.bucketActions.updateVisibleBucketStatus).toBe(
      chromeActions.bucketActions.updateVisibleBucketStatus,
    );
    expect(input.contextMenuActions.closeContextMenus).toBe(closeContextMenus);
    expect(input.contextMenuActions.showBucketContextMenu).toBe(showBucketContextMenu);
    expect(input.contextMenuActions.showContextMenu).toBe(showContextMenu);
    expect(input.contextMenuActions.showWorkspaceContextMenu).toBe(showWorkspaceContextMenu);
    expect(input.refs).toEqual({ tableRef: options.refs.tableRef });
    expect(input.regionPromptActions).toBe(chromeActions.regionPromptActions);
    expect(input.rowSoftCeilingActions.isRowSoftCeilingReached).toBe(
      chromeActions.rowSoftCeilingActions.isRowSoftCeilingReached,
    );
    expect(input.rowSoftCeilingActions.openRowSoftCeilingDialog).toBe(
      chromeActions.rowSoftCeilingActions.openRowSoftCeilingDialog,
    );
    expect(input.setters.setBuckets).toBe(options.store.setBuckets);
    expect(input.setters.setDialog).toBe(setDialog);
    expect(input.setters.setInspector).toBe(options.store.setInspector);
    expect(input.setters.setObjectPage).toBe(options.store.setObjectPage);
    expect(input.setters.setOpeningBucket).toBe(options.store.setOpeningBucket);
    expect(input.setters.setPreview).toBe(options.store.setPreview);
    expect(input.setters.setPreviewRequest).toBe(setPreviewRequest);
    expect(input.setters.setSwitchingConnectionId).toBe(options.store.setSwitchingConnectionId);
    expect(input.snapshotActions.applyConfigSnapshot).toBe(options.store.applyConfigSnapshot);
    expect(input.snapshotActions.applySnapshot).toBe(options.store.applySnapshot);
    expect(input.snapshotActions.applyTabState).toBe(options.store.applyTabState);
    expect(input.snapshotActions.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(input.snapshotActions.latestSnapshot).toBe(options.store.latestSnapshot);
    expect(input).not.toHaveProperty("state");
  });
});
