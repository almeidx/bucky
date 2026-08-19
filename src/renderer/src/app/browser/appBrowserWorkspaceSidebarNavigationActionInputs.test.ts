import { describe, expect, it } from "vitest";
import { buildWorkspaceSidebarNavigationOptions } from "./appBrowserWorkspaceSidebarNavigationActionInputs.js";
import {
  activeTab,
  browserOptions,
  coreActions,
} from "./appBrowserWorkspaceActionInputsTestHelpers.js";

describe("app browser workspace sidebar-navigation action input builders", () => {
  it("projects sidebar navigation inputs from workspace options", () => {
    const options = browserOptions();
    const core = coreActions();
    const tab = activeTab();

    const input = buildWorkspaceSidebarNavigationOptions(options, core, tab);

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.applySnapshot).toBe(options.snapshotActions.applySnapshot);
    expect(input.closeContextMenus).toBe(options.contextMenuActions.closeContextMenus);
    expect(input.cleanupActions).toBe(options.browserRequests.cleanup);
    expect(input.directJumpRequests).toBe(options.browserRequests.directJump);
    expect(input.focusActions).toBe(options.browserRequests.focus);
    expect(input.invalidateBucketListRequest).toBe(
      options.bucketActions.invalidateBucketListRequest,
    );
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.latestSnapshot).toBe(options.snapshotActions.latestSnapshot);
    expect(input.loadAllRequests).toBe(options.browserRequests.loadAll);
    expect(input.loadBuckets).toBe(options.bucketActions.loadBuckets);
    expect(input.pageListRequests).toBe(options.browserRequests.pageList);
    expect(input.refreshPrefix).toBe(core.prefixPageListActions.refreshPrefix);
    expect(input.setBuckets).toBe(options.setters.setBuckets);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
    expect(input.setOpeningBucket).toBe(options.setters.setOpeningBucket);
    expect(input.setPreview).toBe(options.setters.setPreview);
    expect(input.setSwitchingConnectionId).toBe(options.setters.setSwitchingConnectionId);
    expect(input.showBucketContextMenu).toBe(options.contextMenuActions.showBucketContextMenu);
    expect(input.tabActivationRequests).toBe(options.browserRequests.tabActivation);
  });
});
