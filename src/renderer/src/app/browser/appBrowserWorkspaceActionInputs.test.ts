import { beforeEach, describe, expect, it } from "vitest";
import { getVisibleObjectRows } from "../../components/browser/shell/useBrowserViewModel.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getFocusedRowId, getSelectedIndexAnchor } from "../../state/objectListFocusStore.js";
import { getObjectPage, getObjectPageRows } from "../../state/objectPageStore.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";
import type { AppBrowserActions, AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import { buildWorkspaceLoadAllOptions } from "./appBrowserWorkspaceActionInputs.js";
import { buildWorkspaceSidebarNavigationOptions } from "./appBrowserWorkspaceActionInputs.js";
import {
  buildWorkspaceBrowserPanelOptions,
  buildWorkspaceObjectSelectionOptions,
  buildWorkspaceTableViewStateOptions,
} from "./appBrowserWorkspaceTableActionInputs.js";
import {
  browserOptions,
  coreActions,
  loadAllActions,
  objectSelectionController,
  projection,
  tableViewStateActions,
  type Projection,
} from "./appBrowserActionInputsTestHelpers.js";

describe("app browser workspace action input builders", () => {
  let options: AppBrowserActionsOptions;
  let core: AppBrowserCoreActions;
  let loadAll: Pick<LoadAllActions, "cancelLoadAllRows" | "requestLoadAll">;
  let objectSelection: AppBrowserActions["objectSelection"];
  let tableViewState: AppBrowserActions["tableViewStateActions"];

  beforeEach(() => {
    options = browserOptions();
    core = coreActions();
    loadAll = loadAllActions();
    objectSelection = objectSelectionController();
    tableViewState = tableViewStateActions();
  });

  const cases: { name: string; project: () => Projection }[] = [
    {
      name: "object-selection",
      project: () =>
        projection(buildWorkspaceObjectSelectionOptions(options, core), {
          cleanupActions: options.browserRequests.cleanup,
          focusActions: options.browserRequests.focus,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          latestFocusedRowId: getFocusedRowId,
          latestRows: getObjectPageRows,
          latestSelectedIndexAnchor: getSelectedIndexAnchor,
          latestVisibleRows: getVisibleObjectRows,
          tableRef: options.refs.tableRef,
          closeContextMenus: options.contextMenuActions.closeContextMenus,
          loadInspector: core.objectDetailsActions.loadInspector,
          openRow: core.browserNavigationActions.openRow,
          showContextMenu: options.contextMenuActions.showContextMenu,
          updateViewState: core.viewStateActions.updateViewState,
        }),
    },
    {
      name: "table view-state",
      project: () =>
        projection(buildWorkspaceTableViewStateOptions(loadAll, core), {
          requestLoadAll: loadAll.requestLoadAll,
          updateViewState: core.viewStateActions.updateViewState,
        }),
    },
    {
      name: "browser panel",
      project: () =>
        projection(
          buildWorkspaceBrowserPanelOptions(
            options,
            core,
            loadAll,
            objectSelection,
            tableViewState,
          ),
          {
            cancelLoadAllRows: loadAll.cancelLoadAllRows,
            cancelPageListRequest: core.prefixPageListActions.cancelPageListRequest,
            latestActiveTab: options.snapshotActions.latestActiveTab,
            objectSelection,
            onTableScroll: core.onTableScroll,
            openFolderInNewTab: core.browserNavigationActions.openFolderInNewTab,
            openRow: core.browserNavigationActions.openRow,
            refreshPrefix: core.prefixPageListActions.refreshPrefix,
            requestSort: tableViewState.requestSort,
          },
        ),
    },
    {
      name: "sidebar navigation",
      project: () =>
        projection(buildWorkspaceSidebarNavigationOptions(options, core), {
          api: options.api,
          applySnapshot: options.snapshotActions.applySnapshot,
          closeContextMenus: options.contextMenuActions.closeContextMenus,
          cleanupActions: options.browserRequests.cleanup,
          directJumpRequests: options.browserRequests.directJump,
          focusActions: options.browserRequests.focus,
          invalidateBucketListRequest: options.bucketActions.invalidateBucketListRequest,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          latestSnapshot: options.snapshotActions.latestSnapshot,
          loadAllRequests: options.browserRequests.loadAll,
          loadBuckets: options.bucketActions.loadBuckets,
          pageListRequests: options.browserRequests.pageList,
          refreshPrefix: core.prefixPageListActions.refreshPrefix,
          setBuckets: options.setters.setBuckets,
          setObjectPage: options.setters.setObjectPage,
          setOpeningBucket: options.setters.setOpeningBucket,
          setPreview: options.setters.setPreview,
          setSwitchingConnectionId: options.setters.setSwitchingConnectionId,
          showBucketContextMenu: options.contextMenuActions.showBucketContextMenu,
          tabActivationRequests: options.browserRequests.tabActivation,
        }),
    },
    {
      name: "load-all",
      project: () =>
        projection(buildWorkspaceLoadAllOptions(options, core), {
          api: options.api,
          latestDialog: getDialogState,
          loadAllRequests: options.browserRequests.loadAll,
          isRowSoftCeilingReached: options.rowSoftCeilingActions.isRowSoftCeilingReached,
          latestActiveTab: options.snapshotActions.latestActiveTab,
          latestPage: getObjectPage,
          openRowSoftCeilingDialog: options.rowSoftCeilingActions.openRowSoftCeilingDialog,
          setDialog: options.setters.setDialog,
          setObjectPage: options.setters.setObjectPage,
          updateViewState: core.viewStateActions.updateViewState,
          updateVisibleBucketStatus: options.bucketActions.updateVisibleBucketStatus,
        }),
    },
  ];

  it.each(cases)("projects $name inputs", ({ project }) => {
    const { input, expected } = project();

    for (const [key, value] of Object.entries(expected)) {
      expect(input[key]).toBe(value);
    }
  });
});
