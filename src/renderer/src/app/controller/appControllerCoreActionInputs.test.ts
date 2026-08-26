import { describe, expect, it } from "vitest";
import {
  closeContextMenus,
  showBucketContextMenu,
  showContextMenu,
  showWorkspaceContextMenu,
} from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { setPreviewRequest } from "../../state/requestLifecycleStore.js";
import { setReports, setTransfers } from "../../state/transferActivityStore.js";
import { buildCoreBrowserActionsOptions } from "./appControllerCoreBrowserActionInputs.js";
import { buildCoreChromeActionsOptions } from "./useAppControllerCoreActions.js";
import { buildCoreStartupSnapshotActionsOptions } from "./useAppControllerCoreActions.js";
import {
  appBrowserActions,
  appChromeActions,
  coreOptions,
} from "./appControllerCoreActionInputsTestHelpers.js";

const options = coreOptions();
const chromeActions = appChromeActions();
const browserActions = appBrowserActions();

describe("app controller core action input builders", () => {
  it("builds browser inputs from chrome action groups without replacing identities", () => {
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
      "setPreviewTarget",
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

  it("projects chrome action inputs from the core controller options", () => {
    const rootOptions: Parameters<typeof buildCoreChromeActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      refs: options.refs,
      store: options.store,
    };

    const input = buildCoreChromeActionsOptions(rootOptions);

    expect(Object.keys(input)).toEqual([
      "api",
      "browserRequests",
      "refs",
      "setters",
      "snapshotActions",
    ]);
    expect(Object.keys(input.setters)).toEqual([
      "setBucketListNotice",
      "setBuckets",
      "setDialog",
      "setObjectPage",
    ]);
    expect(Object.keys(input.snapshotActions)).toEqual([
      "applyLayoutState",
      "applyRowSoftCeilingSnapshot",
      "applyVerboseLoggingSnapshot",
      "latestActiveTab",
    ]);
    expect(input.api).toBe(options.api);
    expect(Object.keys(input.browserRequests)).toEqual(["bucketList"]);
    expect(input.browserRequests.bucketList).toBe(options.browserRequests.bucketList);
    expect(input.refs).toEqual({ tableRef: options.refs.tableRef });
    expect(input.setters.setBucketListNotice).toBe(options.store.setBucketListNotice);
    expect(input.setters.setBuckets).toBe(options.store.setBuckets);
    expect(input.setters.setDialog).toBe(setDialog);
    expect(input.setters.setObjectPage).toBe(options.store.setObjectPage);
    expect(input.snapshotActions.applyLayoutState).toBe(options.store.applyLayoutState);
    expect(input.snapshotActions.applyRowSoftCeilingSnapshot).toBe(
      options.store.applyRowSoftCeilingSnapshot,
    );
    expect(input.snapshotActions.applyVerboseLoggingSnapshot).toBe(
      options.store.applyVerboseLoggingSnapshot,
    );
    expect(input.snapshotActions.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(input).not.toHaveProperty("state");
  });

  it("builds startup inputs from chrome and browser action groups", () => {
    const rootOptions: Parameters<typeof buildCoreStartupSnapshotActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      store: options.store,
    };

    const input = buildCoreStartupSnapshotActionsOptions(
      rootOptions,
      chromeActions,
      browserActions,
    );

    expect(Object.keys(input)).toEqual([
      "api",
      "applySnapshot",
      "applyTabState",
      "isAppMounted",
      "isRowSoftCeilingReached",
      "latestActiveTab",
      "loadBuckets",
      "loadBucketsWithVisibleBucket",
      "openRowSoftCeilingDialog",
      "pageListRequests",
      "setCanceledPageList",
      "setDialog",
      "setObjectPage",
      "setReports",
      "setStartupError",
      "setTransfers",
    ]);
    expect(input.api).toBe(options.api);
    expect(input.applySnapshot).toBe(options.store.applySnapshot);
    expect(input.applyTabState).toBe(options.store.applyTabState);
    expect(input.isAppMounted).toBe(options.store.isRendererSnapshotMounted);
    expect(input.isRowSoftCeilingReached).toBe(
      chromeActions.rowSoftCeilingActions.isRowSoftCeilingReached,
    );
    expect(input.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(input.loadBuckets).toBe(chromeActions.bucketActions.loadBuckets);
    expect(input.loadBucketsWithVisibleBucket).toBe(
      chromeActions.bucketActions.loadBucketsWithVisibleBucket,
    );
    expect(input.openRowSoftCeilingDialog).toBe(
      chromeActions.rowSoftCeilingActions.openRowSoftCeilingDialog,
    );
    expect(input.pageListRequests).toBe(options.browserRequests.pageList);
    expect(input.setCanceledPageList).toBe(
      browserActions.prefixPageListActions.setCanceledPageList,
    );
    expect(input.setDialog).toBe(setDialog);
    expect(input.setObjectPage).toBe(options.store.setObjectPage);
    expect(input.setReports).toBe(setReports);
    expect(input.setStartupError).toBe(options.store.setStartupError);
    expect(input.setTransfers).toBe(setTransfers);
  });
});
