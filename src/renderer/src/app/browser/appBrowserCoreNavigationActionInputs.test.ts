import { describe, expect, it } from "vitest";
import type { DialogState } from "../../state/dialogStore.js";
import {
  buildCoreBrowserNavigationOptions,
  buildCoreDirectJumpOptions,
  buildCoreObjectDetailsOptions,
  buildCoreRegionAdoptionOptions,
  buildCoreViewStateOptions,
} from "./appBrowserCoreNavigationActionInputs.js";
import { buildCoreBrowserNavigationOptions as buildCoreBrowserNavigationOptionsSource } from "./appBrowserCoreBrowserNavigationActionInputs.js";
import { buildCoreDirectJumpOptions as buildCoreDirectJumpOptionsSource } from "./appBrowserCoreDirectJumpActionInputs.js";
import { buildCoreObjectDetailsOptions as buildCoreObjectDetailsOptionsSource } from "./appBrowserCoreObjectDetailsActionInputs.js";
import { buildCoreRegionAdoptionOptions as buildCoreRegionAdoptionOptionsSource } from "./appBrowserCoreRegionAdoptionActionInputs.js";
import { buildCoreViewStateOptions as buildCoreViewStateOptionsSource } from "./appBrowserCoreViewStateActionInputs.js";
import {
  activeTab,
  browserOptions,
  directJumpActions,
  objectDetailsActions,
  prefixActions,
} from "./appBrowserCoreActionInputsTestHelpers.js";

describe("app browser core navigation action input builders", () => {
  it("re-exports split source builders", () => {
    expect(buildCoreBrowserNavigationOptions).toBe(buildCoreBrowserNavigationOptionsSource);
    expect(buildCoreDirectJumpOptions).toBe(buildCoreDirectJumpOptionsSource);
    expect(buildCoreObjectDetailsOptions).toBe(buildCoreObjectDetailsOptionsSource);
    expect(buildCoreRegionAdoptionOptions).toBe(buildCoreRegionAdoptionOptionsSource);
    expect(buildCoreViewStateOptions).toBe(buildCoreViewStateOptionsSource);
  });

  it("projects object-details inputs", () => {
    const options = browserOptions();
    const tab = activeTab();

    const input = buildCoreObjectDetailsOptions(options, tab);

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.objectDetailsRequests).toBe(options.browserRequests.objectDetails);
    expect(input.setDialog).toBe(options.setters.setDialog);
    expect(input.setInspector).toBe(options.setters.setInspector);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
    expect(input.setPreview).toBe(options.setters.setPreview);
    expect(input.setPreviewRequest).toBe(options.setters.setPreviewRequest);
    expect(input.updateVisibleBucketStatus).toBe(options.bucketActions.updateVisibleBucketStatus);
  });

  it("projects direct-jump inputs from object-details actions", () => {
    const options = browserOptions();
    const detailsActions = objectDetailsActions();
    const tab = activeTab();

    const input = buildCoreDirectJumpOptions(options, detailsActions, tab);

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.applyTabState).toBe(options.snapshotActions.applyTabState);
    expect(input.cleanupActions).toBe(options.browserRequests.cleanup);
    expect(input.directJumpRequests).toBe(options.browserRequests.directJump);
    expect(input.focusActions).toBe(options.browserRequests.focus);
    expect(input.isRowSoftCeilingReached).toBe(
      options.rowSoftCeilingActions.isRowSoftCeilingReached,
    );
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.loadBucketsWithVisibleBucket).toBe(
      options.bucketActions.loadBucketsWithVisibleBucket,
    );
    expect(input.loadObjectDetailsForLocation).toBe(detailsActions.loadObjectDetailsForLocation);
    expect(input.openRowSoftCeilingDialog).toBe(
      options.rowSoftCeilingActions.openRowSoftCeilingDialog,
    );
    expect(input.promptForRegionAdoption).toBe(options.regionPromptActions.promptForRegionAdoption);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
    expect(input.setOpeningBucket).toBe(options.setters.setOpeningBucket);
    expect(input.setPreview).toBe(options.setters.setPreview);
    expect(input.updateVisibleBucketStatus).toBe(options.bucketActions.updateVisibleBucketStatus);
  });

  it("projects region-adoption inputs from prefix and direct-jump actions", () => {
    const options = browserOptions();
    const prefixPageListActions = prefixActions();
    const jumpActions = directJumpActions();
    const dialog: DialogState = { kind: "none" };

    const input = buildCoreRegionAdoptionOptions(
      options,
      prefixPageListActions,
      jumpActions,
      dialog,
    );

    expect(input.api).toBe(options.api);
    expect(input.dialog).toBe(dialog);
    expect(input.applyConfigSnapshot).toBe(options.snapshotActions.applyConfigSnapshot);
    expect(input.jumpPathFromTab).toBe(jumpActions.jumpPathFromTab);
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.refreshPrefix).toBe(prefixPageListActions.refreshPrefix);
    expect(input.setDialog).toBe(options.setters.setDialog);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
  });

  it("projects view-state inputs", () => {
    const options = browserOptions();
    const tab = activeTab();

    const input = buildCoreViewStateOptions(options, tab);

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.applyTabState).toBe(options.snapshotActions.applyTabState);
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
  });

  it("projects browser-navigation inputs from prefix and object-details actions", () => {
    const options = browserOptions();
    const prefixPageListActions = prefixActions();
    const detailsActions = objectDetailsActions();
    const tab = activeTab();

    const input = buildCoreBrowserNavigationOptions(
      options,
      prefixPageListActions,
      detailsActions,
      tab,
    );

    expect(input.activeTab).toBe(tab);
    expect(input.api).toBe(options.api);
    expect(input.applySnapshot).toBe(options.snapshotActions.applySnapshot);
    expect(input.cleanupActions).toBe(options.browserRequests.cleanup);
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.latestSnapshot).toBe(options.snapshotActions.latestSnapshot);
    expect(input.loadBucketsWithVisibleBucket).toBe(
      options.bucketActions.loadBucketsWithVisibleBucket,
    );
    expect(input.loadInspector).toBe(detailsActions.loadInspector);
    expect(input.refreshPrefix).toBe(prefixPageListActions.refreshPrefix);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
  });
});
