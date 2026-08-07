import type { BrowseTabState } from "../../../../shared/types.js";

export interface WorkspaceToolbarModel {
  backButton: WorkspaceToolbarButtonModel;
  filterText: string;
  forwardButton: WorkspaceToolbarButtonModel;
  inspectorButton: WorkspaceToolbarToggleButtonModel;
  pathValue: string;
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

export interface WorkspaceToolbarModelOptions {
  activeTab?: BrowseTabState;
  inspectorOpen: boolean;
  transferDrawerOpen: boolean;
}

export function buildWorkspaceToolbarModel({
  activeTab,
  inspectorOpen,
  transferDrawerOpen,
}: WorkspaceToolbarModelOptions): WorkspaceToolbarModel {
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
    pathValue: activeTab?.prefix ?? "",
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
