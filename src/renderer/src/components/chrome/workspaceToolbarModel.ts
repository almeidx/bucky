import type { BrowseTabState } from "../../../../shared/types.js";
import type { PageListRequestState } from "../../state/requestLifecycleStore.js";

export interface WorkspaceToolbarModel {
  backButton: WorkspaceToolbarButtonModel;
  filterText: string;
  forwardButton: WorkspaceToolbarButtonModel;
  inspectorButton: WorkspaceToolbarToggleButtonModel;
  createButton: WorkspaceToolbarButtonModel;
  pathValue: string;
  refreshButton: WorkspaceToolbarRefreshButtonModel;
  transferButton: WorkspaceToolbarToggleButtonModel;
  upButton: WorkspaceToolbarButtonModel;
  uploadButton: WorkspaceToolbarButtonModel;
}

export interface WorkspaceToolbarButtonModel {
  ariaLabel: string;
  disabled: boolean;
  tooltip: string;
}

export interface WorkspaceToolbarToggleButtonModel extends WorkspaceToolbarButtonModel {
  pressed: boolean;
}

export interface WorkspaceToolbarRefreshButtonModel extends WorkspaceToolbarButtonModel {
  refreshing: boolean;
}

export interface WorkspaceToolbarModelOptions {
  activeTab?: BrowseTabState;
  inspectorOpen: boolean;
  pageListRequest?: PageListRequestState;
  transferDrawerOpen: boolean;
}

export function buildWorkspaceToolbarModel({
  activeTab,
  inspectorOpen,
  pageListRequest,
  transferDrawerOpen,
}: WorkspaceToolbarModelOptions): WorkspaceToolbarModel {
  const refreshRequest = pageListRequest?.kind === "refresh" ? pageListRequest : undefined;

  return {
    backButton: {
      ariaLabel: "Back",
      disabled: !activeTab?.historyBack?.length,
      tooltip: "Back",
    },
    filterText: activeTab?.filterText ?? "",
    forwardButton: {
      ariaLabel: "Forward",
      disabled: !activeTab?.historyForward?.length,
      tooltip: "Forward",
    },
    inspectorButton: toggleButtonModel(
      inspectorOpen ? "Hide inspector" : "Show inspector",
      inspectorOpen,
    ),
    createButton: {
      ariaLabel: "Create folder or text file",
      disabled: !activeTab?.connectionId || !activeTab.bucket,
      tooltip: "Create folder or text file",
    },
    pathValue: activeTab?.prefix ?? "",
    refreshButton: {
      ariaLabel: "Refresh",
      disabled: Boolean(refreshRequest && !refreshRequest.allowRefreshSupersession),
      refreshing: Boolean(refreshRequest && !refreshRequest.canceling),
      tooltip: "Refresh",
    },
    transferButton: toggleButtonModel("Toggle transfers", transferDrawerOpen),
    upButton: {
      ariaLabel: "Up",
      disabled: !activeTab?.prefix,
      tooltip: "Up",
    },
    uploadButton: {
      ariaLabel: "Upload files or folders",
      disabled: !activeTab?.connectionId || !activeTab.bucket,
      tooltip: "Upload files or folders",
    },
  };
}

function toggleButtonModel(ariaLabel: string, pressed: boolean): WorkspaceToolbarToggleButtonModel {
  return {
    ariaLabel,
    disabled: false,
    pressed,
    tooltip: ariaLabel,
  };
}
