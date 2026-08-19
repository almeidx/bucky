import { describe, expect, it } from "vitest";
import {
  buildCorePrefixPageListOptions,
  buildCoreTabLifecycleOptions,
} from "./appBrowserCoreListingActionInputs.js";
import {
  activeTab,
  browserOptions,
  objectPage,
  prefixActions,
} from "./appBrowserCoreActionInputsTestHelpers.js";

describe("app browser core listing action input builders", () => {
  it("projects prefix-page-list inputs", () => {
    const options = browserOptions();
    const tab = activeTab();
    const page = objectPage();

    const input = buildCorePrefixPageListOptions(options, tab, page);

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.page).toBe(page);
    expect(input.applyTabState).toBe(options.snapshotActions.applyTabState);
    expect(input.directJumpRequests).toBe(options.browserRequests.directJump);
    expect(input.isRowSoftCeilingReached).toBe(
      options.rowSoftCeilingActions.isRowSoftCeilingReached,
    );
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.openRowSoftCeilingDialog).toBe(
      options.rowSoftCeilingActions.openRowSoftCeilingDialog,
    );
    expect(input.pageListRequests).toBe(options.browserRequests.pageList);
    expect(input.promptForRegionAdoption).toBe(options.regionPromptActions.promptForRegionAdoption);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
    expect(input.setOpeningBucket).toBe(options.setters.setOpeningBucket);
    expect(input.updateVisibleBucketStatus).toBe(options.bucketActions.updateVisibleBucketStatus);
  });

  it("projects tab-lifecycle inputs from prefix-page-list actions", () => {
    const options = browserOptions();
    const tab = activeTab();
    const prefixPageListActions = prefixActions();

    const input = buildCoreTabLifecycleOptions(options, prefixPageListActions, tab);

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.applySnapshot).toBe(options.snapshotActions.applySnapshot);
    expect(input.cleanupActions).toBe(options.browserRequests.cleanup);
    expect(input.closeContextMenus).toBe(options.contextMenuActions.closeContextMenus);
    expect(input.focusActions).toBe(options.browserRequests.focus);
    expect(input.invalidateBucketListRequest).toBe(
      options.bucketActions.invalidateBucketListRequest,
    );
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.latestSnapshot).toBe(options.snapshotActions.latestSnapshot);
    expect(input.loadBuckets).toBe(options.bucketActions.loadBuckets);
    expect(input.refreshPrefix).toBe(prefixPageListActions.refreshPrefix);
    expect(input.setBuckets).toBe(options.setters.setBuckets);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
    expect(input.setOpeningBucket).toBe(options.setters.setOpeningBucket);
    expect(input.setPreview).toBe(options.setters.setPreview);
    expect(input.tabActivationRequests).toBe(options.browserRequests.tabActivation);
  });
});
