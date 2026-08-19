import { beforeEach, describe, expect, it } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import {
  buildCorePrefixPageListOptions,
  buildCoreTabLifecycleOptions,
} from "./appBrowserCoreListingActionInputs.js";
import { buildCoreBrowserNavigationOptions } from "./appBrowserCoreBrowserNavigationActionInputs.js";
import { buildCoreDirectJumpOptions } from "./appBrowserCoreDirectJumpActionInputs.js";
import { buildCoreObjectDetailsOptions } from "./appBrowserCoreObjectDetailsActionInputs.js";
import { buildCoreRegionAdoptionOptions } from "./appBrowserCoreRegionAdoptionActionInputs.js";
import { buildCoreViewStateOptions } from "./appBrowserCoreViewStateActionInputs.js";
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
  objectPage,
  prefixActions,
  projection,
  type Projection,
} from "./appBrowserActionInputsTestHelpers.js";

describe("app browser core action input builders", () => {
  const dialog: DialogState = { kind: "none" };
  let options: AppBrowserActionsOptions;
  let tab: BrowseTabState;
  let page: ObjectPageState;
  let prefixPageListActions: PrefixPageListActions;
  let detailsActions: ObjectDetailsActions;
  let jumpActions: DirectJumpActions;

  beforeEach(() => {
    options = browserOptions();
    tab = activeTab();
    page = objectPage();
    prefixPageListActions = prefixActions();
    detailsActions = objectDetailsActions();
    jumpActions = directJumpActions();
  });

  const cases: { name: string; project: () => Projection }[] = [
    {
      name: "object-details",
      project: () =>
        projection(buildCoreObjectDetailsOptions(options, tab), {
          activeTab: tab,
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
        projection(buildCoreDirectJumpOptions(options, detailsActions, tab), {
          activeTab: tab,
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
        projection(
          buildCoreRegionAdoptionOptions(options, prefixPageListActions, jumpActions, dialog),
          {
            api: options.api,
            dialog,
            applyConfigSnapshot: options.snapshotActions.applyConfigSnapshot,
            jumpPathFromTab: jumpActions.jumpPathFromTab,
            latestActiveTab: options.snapshotActions.latestActiveTab,
            refreshPrefix: prefixPageListActions.refreshPrefix,
            setDialog: options.setters.setDialog,
            setObjectPage: options.setters.setObjectPage,
          },
        ),
    },
    {
      name: "view-state",
      project: () =>
        projection(buildCoreViewStateOptions(options, tab), {
          activeTab: tab,
          api: options.api,
          applyTabState: options.snapshotActions.applyTabState,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          setObjectPage: options.setters.setObjectPage,
        }),
    },
    {
      name: "browser-navigation",
      project: () =>
        projection(
          buildCoreBrowserNavigationOptions(options, prefixPageListActions, detailsActions, tab),
          {
            activeTab: tab,
            api: options.api,
            applySnapshot: options.snapshotActions.applySnapshot,
            cleanupActions: options.browserRequests.cleanup,
            latestActiveTab: options.snapshotActions.latestActiveTab,
            latestSnapshot: options.snapshotActions.latestSnapshot,
            loadBucketsWithVisibleBucket: options.bucketActions.loadBucketsWithVisibleBucket,
            loadInspector: detailsActions.loadInspector,
            refreshPrefix: prefixPageListActions.refreshPrefix,
            setObjectPage: options.setters.setObjectPage,
          },
        ),
    },
    {
      name: "prefix-page-list",
      project: () =>
        projection(buildCorePrefixPageListOptions(options, tab, page), {
          activeTab: tab,
          api: options.api,
          page,
          applyTabState: options.snapshotActions.applyTabState,
          directJumpRequests: options.browserRequests.directJump,
          isRowSoftCeilingReached: options.rowSoftCeilingActions.isRowSoftCeilingReached,
          latestActiveTab: options.snapshotActions.latestActiveTab,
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
        projection(buildCoreTabLifecycleOptions(options, prefixPageListActions, tab), {
          activeTab: tab,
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
