import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import type { MouseEvent } from "react";
import { useEffect, useRef, useState } from "react";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectCreationActions } from "../browser/object-actions/create/useObjectCreationActions.js";
import type { DirectJumpActions } from "../../app/direct-jump/useDirectJumpActions.js";
import type { LoadAllActions } from "../../app/load-all/useLoadAllActions.js";
import type { PrefixPageListActions } from "../../app/prefixes/prefixPageListTypes.js";
import type { BrowserNavigationActions } from "../browser/navigation/useBrowserNavigationActions.js";
import type { ObjectTableViewStateActions } from "../browser/object-table/objectTableViewStateActions.js";
import type { TransferActions } from "../transfers/useTransferActions.js";
import type { LayoutActions } from "./useLayoutActions.js";
import type { TabLifecycleActions } from "./useTabLifecycleActions.js";
import { clearFilterDraft, filterDraftStore } from "../../state/filterDraftStore.js";
import { getRendererActiveTab, useRendererActiveTabId } from "../../state/rendererSnapshotStore.js";
import { requestLifecycleStore } from "../../state/requestLifecycleStore.js";

export interface WorkspaceTopBarActionsOptions {
  activateTab: TabLifecycleActions["activateTab"];
  cancelLoadAllRows: LoadAllActions["cancelLoadAllRows"];
  closeTab: TabLifecycleActions["closeTab"];
  closeTabFromAuxClick: TabLifecycleActions["closeTabFromAuxClick"];
  creatingNewTab: TabLifecycleActions["creatingNewTab"];
  cancelPageListRequest: PrefixPageListActions["cancelPageListRequest"];
  jumpPath: DirectJumpActions["jumpPath"];
  navigateHistory: BrowserNavigationActions["navigateHistory"];
  navigateUp: BrowserNavigationActions["navigateUp"];
  openNewTab: TabLifecycleActions["openNewTab"];
  refreshPrefix: PrefixPageListActions["refreshPrefix"];
  requestLoadAll: LoadAllActions["requestLoadAll"];
  requestUpload: TransferActions["requestUpload"];
  openCreateObjectDialog: ObjectCreationActions["openCreateObjectDialog"];
  setDiagnosticsOpen: LayoutActions["setDiagnosticsOpen"];
  toggleInspector: LayoutActions["toggleInspector"];
  toggleTransferDrawer: LayoutActions["toggleTransferDrawer"];
  updateFilterText: ObjectTableViewStateActions["updateFilterText"];
}

export interface WorkspaceTopBarActions {
  activatingTabId?: BrowseTabState["id"];
  creatingNewTab: boolean;
  onActivateTab(tab: BrowseTabState): void;
  onCancelLoadAll(): void;
  onCloseTab(tab: BrowseTabState): Promise<void>;
  onCloseTabAuxClick(tab: BrowseTabState, event: MouseEvent): void;
  onFilterTextChange(value: string): void;
  onNavigateHistory(direction: "back" | "forward"): void;
  onNewFolder(): void;
  onNewTextFile(): void;
  onNavigateUp(): void;
  onNewTab(): void;
  onOpenDiagnostics(): void;
  onPathSubmit(value: string): Promise<void>;
  onRefresh(): void;
  onRequestLoadAll(reason: "filter" | "manual" | "sort"): void;
  onToggleInspector(): void;
  onToggleTransfers(): void;
  onUpload(): void;
}

export function useWorkspaceTopBarActions({
  activateTab,
  cancelLoadAllRows,
  cancelPageListRequest,
  closeTab,
  closeTabFromAuxClick,
  creatingNewTab,
  jumpPath,
  navigateHistory,
  navigateUp,
  openNewTab,
  refreshPrefix,
  requestLoadAll,
  requestUpload,
  openCreateObjectDialog,
  setDiagnosticsOpen,
  toggleInspector,
  toggleTransferDrawer,
  updateFilterText,
}: WorkspaceTopBarActionsOptions): WorkspaceTopBarActions {
  // This hook runs in the app root, so it subscribes to the active tab's id
  // rather than the tab: the pending filter edit has to be flushed and dropped
  // when the user switches tabs, but not when they edit the prefix, the filter
  // or the sort of the tab they are already on. The handlers below read the
  // whole tab when they run.
  const activeTabId = useRendererActiveTabId();
  const [activatingTabId, setActivatingTabId] = useState<BrowseTabState["id"]>();
  const tabActivationSequenceRef = useRef(0);
  const filterDebouncer = useDebouncer(
    (
      persist: WorkspaceTopBarActionsOptions["updateFilterText"],
      tabId: BrowseTabState["id"] | undefined,
      value: string,
    ) => {
      void persist(value)
        .catch(() => undefined)
        .finally(() => {
          const draft = filterDraftStore.state.draft;
          if (draft && draft.tabId === tabId && draft.value === value) {
            clearFilterDraft();
          }
        });
    },
    { wait: 200, onUnmount: (debouncer) => debouncer.flush() },
  );

  useEffect(
    () => () => {
      filterDebouncer.flush();
      clearFilterDraft();
    },
    [activeTabId, filterDebouncer],
  );
  useEffect(
    () => () => {
      tabActivationSequenceRef.current += 1;
    },
    [],
  );

  return {
    activatingTabId,
    creatingNewTab,
    onActivateTab: (tab) => {
      tabActivationSequenceRef.current += 1;
      const activationSequence = tabActivationSequenceRef.current;
      setActivatingTabId(tab.id);

      const finishActivation = (): void => {
        if (tabActivationSequenceRef.current === activationSequence) {
          setActivatingTabId(undefined);
        }
      };
      void activateTab(tab).then(finishActivation, finishActivation);
    },
    onCancelLoadAll: () => {
      const loadAllRequest = requestLifecycleStore.state.loadAllRequest;
      if (loadAllRequest && !loadAllRequest.canceling) {
        cancelLoadAllRows();
      }
    },
    onCloseTab: closeTab,
    onCloseTabAuxClick: closeTabFromAuxClick,
    onFilterTextChange: (value) =>
      filterDebouncer.maybeExecute(updateFilterText, getRendererActiveTab()?.id, value),
    onNavigateHistory: (direction) => void navigateHistory(direction),
    onNewFolder: () => openCreateObjectDialog("folder"),
    onNewTextFile: () => openCreateObjectDialog("text-file"),
    onNavigateUp: () => void navigateUp(),
    onNewTab: () => void openNewTab(),
    onOpenDiagnostics: () => void setDiagnosticsOpen(true),
    onPathSubmit: (value) => jumpPath(value, { feedbackTarget: "field" }),
    onRefresh: () => {
      const pageListRequest = requestLifecycleStore.state.pageListRequest;
      if (pageListRequest?.kind === "refresh" && !pageListRequest.allowRefreshSupersession) {
        if (!pageListRequest.canceling) {
          cancelPageListRequest();
        }
        return;
      }
      const activeTab = getRendererActiveTab();
      if (activeTab) {
        void refreshPrefix(activeTab);
      }
    },
    onRequestLoadAll: requestLoadAll,
    onToggleInspector: () => void toggleInspector(),
    onToggleTransfers: () => void toggleTransferDrawer(),
    onUpload: () => void requestUpload(),
  };
}
