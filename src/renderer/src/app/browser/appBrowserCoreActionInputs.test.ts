import { beforeEach, describe, expect, it } from "vitest";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getObjectPage } from "../../state/objectPageStore.js";
import { createTabWriteQueue } from "../../components/browser/view-state/tabWriteQueue.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import {
  buildCorePrefixPageListOptions,
  buildCoreTabLifecycleOptions,
} from "./appBrowserCoreListingActionInputs.js";
import { buildCoreBrowserNavigationOptions } from "./appBrowserCoreActionInputs.js";
import { buildCoreDirectJumpOptions } from "./appBrowserCoreActionInputs.js";
import { buildCoreObjectDetailsOptions } from "./appBrowserCoreActionInputs.js";
import { buildCoreRegionAdoptionOptions } from "./appBrowserCoreActionInputs.js";
import { buildCoreViewStateOptions } from "./appBrowserCoreActionInputs.js";
import { buildCoreBrowserNavigationOptions as buildCoreBrowserNavigationOptionsSource } from "./appBrowserCoreActionInputs.js";
import { buildCoreDirectJumpOptions as buildCoreDirectJumpOptionsSource } from "./appBrowserCoreActionInputs.js";
import { buildCoreObjectDetailsOptions as buildCoreObjectDetailsOptionsSource } from "./appBrowserCoreActionInputs.js";
import { buildCoreRegionAdoptionOptions as buildCoreRegionAdoptionOptionsSource } from "./appBrowserCoreActionInputs.js";
import { buildCoreViewStateOptions as buildCoreViewStateOptionsSource } from "./appBrowserCoreActionInputs.js";
import {
  browserOptions,
  directJumpActions,
  objectDetailsActions,
  prefixActions,
  projection,
  type Projection,
} from "./appBrowserActionInputsTestHelpers.js";

describe("app browser core action input builders", () => {
  let options: AppBrowserActionsOptions;
  let prefixPageListActions: PrefixPageListActions;
  let detailsActions: ObjectDetailsActions;
  let jumpActions: DirectJumpActions;
  const tabWriteQueue = createTabWriteQueue();

  beforeEach(() => {
    options = browserOptions();
    prefixPageListActions = prefixActions();
    detailsActions = objectDetailsActions();
    jumpActions = directJumpActions();
  });

  const cases: { name: string; project: () => Projection }[] = [
    {
      name: "object-details",
      project: () =>
        projection(buildCoreObjectDetailsOptions(options), {
          api: options.api,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          objectDetailsRequests: options.browserRequests.objectDetails,
          setDialog: options.setters.setDialog,
          setInspector: options.setters.setInspector,
          setObjectPage: options.setters.setObjectPage,
          setPreview: options.setters.setPreview,
          setPreviewRequest: options.setters.setPreviewRequest,
          updateVisibleBucketStatus: options.bucketActions.updateVisibleBucketStatus,
        }),
    },
    {
      name: "direct-jump",
      project: () =>
        projection(buildCoreDirectJumpOptions(options, detailsActions), {
          api: options.api,
          applyTabState: options.snapshotActions.applyTabState,
          cleanupActions: options.browserRequests.cleanup,
          directJumpRequests: options.browserRequests.directJump,
          focusActions: options.browserRequests.focus,
          isRowSoftCeilingReached: options.rowSoftCeilingActions.isRowSoftCeilingReached,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          loadBucketsWithVisibleBucket: options.bucketActions.loadBucketsWithVisibleBucket,
          loadObjectDetailsForLocation: detailsActions.loadObjectDetailsForLocation,
          openRowSoftCeilingDialog: options.rowSoftCeilingActions.openRowSoftCeilingDialog,
          promptForRegionAdoption: options.regionPromptActions.promptForRegionAdoption,
          setObjectPage: options.setters.setObjectPage,
          setOpeningBucket: options.setters.setOpeningBucket,
          setPreview: options.setters.setPreview,
          updateVisibleBucketStatus: options.bucketActions.updateVisibleBucketStatus,
        }),
    },
    {
      name: "region-adoption",
      project: () =>
        projection(buildCoreRegionAdoptionOptions(options, prefixPageListActions, jumpActions), {
          api: options.api,
          latestDialog: getDialogState,
          applyConfigSnapshot: options.snapshotActions.applyConfigSnapshot,
          jumpPathFromTab: jumpActions.jumpPathFromTab,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          refreshPrefix: prefixPageListActions.refreshPrefix,
          setDialog: options.setters.setDialog,
          setObjectPage: options.setters.setObjectPage,
        }),
    },
    {
      name: "view-state",
      project: () =>
        projection(buildCoreViewStateOptions(options, tabWriteQueue), {
          api: options.api,
          applyTabState: options.snapshotActions.applyTabState,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          setObjectPage: options.setters.setObjectPage,
          tabWriteQueue,
        }),
    },
    {
      name: "browser-navigation",
      project: () =>
        projection(
          buildCoreBrowserNavigationOptions(
            options,
            prefixPageListActions,
            detailsActions,
            tabWriteQueue,
          ),
          {
            api: options.api,
            applySnapshot: options.snapshotActions.applySnapshot,
            cleanupActions: options.browserRequests.cleanup,
            latestActiveTab: options.snapshotActions.latestActiveTab,
            latestSnapshot: options.snapshotActions.latestSnapshot,
            loadBucketsWithVisibleBucket: options.bucketActions.loadBucketsWithVisibleBucket,
            loadInspector: detailsActions.loadInspector,
            refreshPrefix: prefixPageListActions.refreshPrefix,
            setObjectPage: options.setters.setObjectPage,
            tabWriteQueue,
          },
        ),
    },
    {
      name: "prefix-page-list",
      project: () =>
        projection(buildCorePrefixPageListOptions(options), {
          api: options.api,
          applyTabState: options.snapshotActions.applyTabState,
          directJumpRequests: options.browserRequests.directJump,
          isRowSoftCeilingReached: options.rowSoftCeilingActions.isRowSoftCeilingReached,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          latestPage: getObjectPage,
          openRowSoftCeilingDialog: options.rowSoftCeilingActions.openRowSoftCeilingDialog,
          pageListRequests: options.browserRequests.pageList,
          promptForRegionAdoption: options.regionPromptActions.promptForRegionAdoption,
          setObjectPage: options.setters.setObjectPage,
          setOpeningBucket: options.setters.setOpeningBucket,
          updateVisibleBucketStatus: options.bucketActions.updateVisibleBucketStatus,
        }),
    },
    {
      name: "tab-lifecycle",
      project: () =>
        projection(buildCoreTabLifecycleOptions(options, prefixPageListActions), {
          api: options.api,
          applySnapshot: options.snapshotActions.applySnapshot,
          cleanupActions: options.browserRequests.cleanup,
          closeContextMenus: options.contextMenuActions.closeContextMenus,
          focusActions: options.browserRequests.focus,
          invalidateBucketListRequest: options.bucketActions.invalidateBucketListRequest,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          latestSnapshot: options.snapshotActions.latestSnapshot,
          loadBuckets: options.bucketActions.loadBuckets,
          refreshPrefix: prefixPageListActions.refreshPrefix,
          setBuckets: options.setters.setBuckets,
          setObjectPage: options.setters.setObjectPage,
          setOpeningBucket: options.setters.setOpeningBucket,
          setPreview: options.setters.setPreview,
          tabActivationRequests: options.browserRequests.tabActivation,
        }),
    },
  ];

  it("re-exports split source builders", () => {
    expect(buildCoreBrowserNavigationOptions).toBe(buildCoreBrowserNavigationOptionsSource);
    expect(buildCoreDirectJumpOptions).toBe(buildCoreDirectJumpOptionsSource);
    expect(buildCoreObjectDetailsOptions).toBe(buildCoreObjectDetailsOptionsSource);
    expect(buildCoreRegionAdoptionOptions).toBe(buildCoreRegionAdoptionOptionsSource);
    expect(buildCoreViewStateOptions).toBe(buildCoreViewStateOptionsSource);
  });

  it.each(cases)("projects $name inputs", ({ project }) => {
    const { input, expected } = project();

    for (const [key, value] of Object.entries(expected)) {
      expect(input[key]).toBe(value);
    }
  });
});
