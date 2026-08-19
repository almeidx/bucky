import { beforeEach, describe, expect, it } from "vitest";
import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";
import type { AppBrowserActions, AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import { buildWorkspaceLoadAllOptions } from "./appBrowserWorkspaceLoadAllActionInputs.js";
import { buildWorkspaceSidebarNavigationOptions } from "./appBrowserWorkspaceSidebarNavigationActionInputs.js";
import {
  buildWorkspaceBrowserPanelOptions,
  buildWorkspaceObjectSelectionOptions,
  buildWorkspaceTableViewStateOptions,
} from "./appBrowserWorkspaceTableActionInputs.js";
import {
  activeTab,
  browserOptions,
  coreActions,
  loadAllActions,
  objectPage,
  objectSelectionController,
  projection,
  tableViewStateActions,
  type Projection,
} from "./appBrowserActionInputsTestHelpers.js";

describe("app browser workspace action input builders", () => {
  const dialog: DialogState = { kind: "none" };
  let options: AppBrowserActionsOptions;
  let core: AppBrowserCoreActions;
  let tab: BrowseTabState;
  let page: ObjectPageState;
  let visibleRows: ObjectRow[];
  let loadAll: Pick<LoadAllActions, "cancelLoadAllRows" | "requestLoadAll">;
  let objectSelection: AppBrowserActions["objectSelection"];
  let tableViewState: AppBrowserActions["tableViewStateActions"];

  beforeEach(() => {
    options = browserOptions();
    core = coreActions();
    tab = activeTab();
    page = objectPage();
    visibleRows = page.rows.slice(0, 1);
    loadAll = loadAllActions();
    objectSelection = objectSelectionController();
    tableViewState = tableViewStateActions();
  });

  const cases: { name: string; project: () => Projection }[] = [
    {
      name: "object-selection",
      project: () =>
        projection(
          buildWorkspaceObjectSelectionOptions(options, core, tab, page.rows, visibleRows),
          {
            activeTab: tab,
            cleanupActions: options.browserRequests.cleanup,
            focusActions: options.browserRequests.focus,
            rows: page.rows,
            tableRef: options.refs.tableRef,
            visibleRows,
            closeContextMenus: options.contextMenuActions.closeContextMenus,
            loadInspector: core.objectDetailsActions.loadInspector,
            openRow: core.browserNavigationActions.openRow,
            showContextMenu: options.contextMenuActions.showContextMenu,
            updateViewState: core.viewStateActions.updateViewState,
          },
        ),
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
            tab,
          ),
          {
            activeTab: tab,
            cancelLoadAllRows: loadAll.cancelLoadAllRows,
            cancelPageListRequest: core.prefixPageListActions.cancelPageListRequest,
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
        projection(buildWorkspaceSidebarNavigationOptions(options, core, tab), {
          activeTab: tab,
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
        projection(buildWorkspaceLoadAllOptions(options, core, dialog, page, tab), {
          activeTab: tab,
          api: options.api,
          dialog,
          page,
          loadAllRequests: options.browserRequests.loadAll,
          isRowSoftCeilingReached: options.rowSoftCeilingActions.isRowSoftCeilingReached,
          latestActiveTab: options.snapshotActions.latestActiveTab,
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
