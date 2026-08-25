import type { RefObject } from "react";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { PageListRequestState } from "../../state/requestLifecycleStore.js";
import type { WorkspaceTopBarActions } from "./useWorkspaceTopBarActions.js";

export interface WorkspaceTopBarDataProps {
  activeTab?: BrowseTabState;
  filterInputRef?: RefObject<HTMLInputElement | null>;
  inspectorOpen: boolean;
  page: ObjectPageState;
  pageListRequest?: PageListRequestState;
  pathInputRef?: RefObject<HTMLInputElement | null>;
  tabs: BrowseTabState[];
  transferDrawerOpen: boolean;
}

export type WorkspaceTopBarProps = WorkspaceTopBarDataProps & WorkspaceTopBarActions;

export interface WorkspaceTabStripProps {
  activeTab?: BrowseTabState;
  activatingTabId?: BrowseTabState["id"];
  creatingNewTab: WorkspaceTopBarActions["creatingNewTab"];
  tabs: BrowseTabState[];
  onCloseTab: WorkspaceTopBarActions["onCloseTab"];
  onCloseTabAuxClick: WorkspaceTopBarActions["onCloseTabAuxClick"];
  onNewTab: WorkspaceTopBarActions["onNewTab"];
}

export interface WorkspaceToolbarLoadStatusProps {
  filterText: string;
  page: ObjectPageState;
  visibleRowCount: number;
  onCancelLoadAll: WorkspaceTopBarActions["onCancelLoadAll"];
  onRequestLoadAll: WorkspaceTopBarActions["onRequestLoadAll"];
}

export interface WorkspaceToolbarProps {
  activeTab?: BrowseTabState;
  filterInputRef?: RefObject<HTMLInputElement | null>;
  inspectorOpen: boolean;
  page: ObjectPageState;
  pageListRequest?: PageListRequestState;
  pathInputRef?: RefObject<HTMLInputElement | null>;
  transferDrawerOpen: boolean;
  onFilterTextChange: WorkspaceTopBarActions["onFilterTextChange"];
  onNavigateHistory: WorkspaceTopBarActions["onNavigateHistory"];
  onNewFolder: WorkspaceTopBarActions["onNewFolder"];
  onNewTextFile: WorkspaceTopBarActions["onNewTextFile"];
  onNavigateUp: WorkspaceTopBarActions["onNavigateUp"];
  onOpenDiagnostics: WorkspaceTopBarActions["onOpenDiagnostics"];
  onPathSubmit: WorkspaceTopBarActions["onPathSubmit"];
  onRefresh: WorkspaceTopBarActions["onRefresh"];
  onCancelLoadAll: WorkspaceTopBarActions["onCancelLoadAll"];
  onRequestLoadAll: WorkspaceTopBarActions["onRequestLoadAll"];
  onToggleInspector: WorkspaceTopBarActions["onToggleInspector"];
  onToggleTransfers: WorkspaceTopBarActions["onToggleTransfers"];
  onUpload: WorkspaceTopBarActions["onUpload"];
}
