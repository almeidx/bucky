import { describe, expect, it } from "vitest";
import type { AppBrowserActions } from "./appBrowserActionTypes.js";
import {
  buildWorkspaceBrowserPanelOptions,
  buildWorkspaceObjectSelectionOptions,
  buildWorkspaceTableViewStateOptions,
} from "./appBrowserWorkspaceTableActionInputs.js";
import {
  activeTab,
  browserOptions,
  coreActions,
  mockAsyncFn,
  objectPage,
} from "./appBrowserWorkspaceActionInputsTestHelpers.js";

describe("app browser workspace table action input builders", () => {
  it("projects object-selection inputs from browser options and core actions", () => {
    const options = browserOptions();
    const core = coreActions();
    const page = objectPage();
    const tab = activeTab();
    const visibleRows = page.rows.slice(0, 1);

    const input = buildWorkspaceObjectSelectionOptions(options, core, tab, page.rows, visibleRows);

    expect(input.activeTab).toBe(tab);
    expect(input.cleanupActions).toBe(options.browserRequests.cleanup);
    expect(input.focusActions).toBe(options.browserRequests.focus);
    expect(input.rows).toBe(page.rows);
    expect(input.tableRef).toBe(options.refs.tableRef);
    expect(input.visibleRows).toBe(visibleRows);
    expect(input.closeContextMenus).toBe(options.contextMenuActions.closeContextMenus);
    expect(input.loadInspector).toBe(core.objectDetailsActions.loadInspector);
    expect(input.openRow).toBe(core.browserNavigationActions.openRow);
    expect(input.showContextMenu).toBe(options.contextMenuActions.showContextMenu);
    expect(input.updateViewState).toBe(core.viewStateActions.updateViewState);
  });

  it("projects table view-state inputs from prior workspace actions", () => {
    const core = coreActions();
    const loadAllActions = {
      cancelLoadAllRows: mockAsyncFn(),
      requestLoadAll: mockAsyncFn(),
    };

    const input = buildWorkspaceTableViewStateOptions(loadAllActions, core);

    expect(input.requestLoadAll).toBe(loadAllActions.requestLoadAll);
    expect(input.updateViewState).toBe(core.viewStateActions.updateViewState);
  });

  it("projects browser panel inputs from prior workspace actions", () => {
    const options = browserOptions();
    const core = coreActions();
    const loadAllActions = {
      cancelLoadAllRows: mockAsyncFn(),
      requestLoadAll: mockAsyncFn(),
    };
    const objectSelection = {
      marker: "object-selection",
    } as unknown as AppBrowserActions["objectSelection"];
    const tableViewStateActions = {
      requestSort: mockAsyncFn(),
    } as unknown as AppBrowserActions["tableViewStateActions"];
    const tab = activeTab();

    const input = buildWorkspaceBrowserPanelOptions(
      options,
      core,
      loadAllActions,
      objectSelection,
      tableViewStateActions,
      tab,
    );

    expect(input.activeTab).toBe(tab);
    expect(input.cancelLoadAllRows).toBe(loadAllActions.cancelLoadAllRows);
    expect(input.cancelPageListRequest).toBe(core.prefixPageListActions.cancelPageListRequest);
    expect(input.objectSelection).toBe(objectSelection);
    expect(input.onTableScroll).toBe(core.onTableScroll);
    expect(input.openFolderInNewTab).toBe(core.browserNavigationActions.openFolderInNewTab);
    expect(input.openRow).toBe(core.browserNavigationActions.openRow);
    expect(input.refreshPrefix).toBe(core.prefixPageListActions.refreshPrefix);
    expect(input.requestSort).toBe(tableViewStateActions.requestSort);
  });
});
