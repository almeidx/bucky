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
  className: string;
  disabled: boolean;
  title: string;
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
      className: "icon-button subtle",
      disabled: !activeTab?.historyBack?.length,
      title: "Back",
    },
    filterText: activeTab?.filterText ?? "",
    forwardButton: {
      ariaLabel: "Forward",
      className: "icon-button subtle",
      disabled: !activeTab?.historyForward?.length,
      title: "Forward",
    },
    inspectorButton: toggleButtonModel("Toggle inspector", inspectorOpen),
    pathValue: activeTab?.prefix ?? "",
    transferButton: toggleButtonModel("Toggle transfers", transferDrawerOpen),
    upButton: {
      ariaLabel: "Up",
      className: "icon-button subtle",
      disabled: !activeTab?.prefix,
      title: "Up",
    },
    uploadButton: {
      ariaLabel: "Upload files or folders",
      className: "icon-button",
      disabled: !activeTab?.connectionId || !activeTab.bucket,
      title: "Upload files or folders",
    },
  };
}

function toggleButtonModel(ariaLabel: string, pressed: boolean): WorkspaceToolbarToggleButtonModel {
  return {
    ariaLabel,
    className: pressed ? "icon-button active-tool" : "icon-button subtle",
    disabled: false,
    pressed,
    title: ariaLabel,
  };
}
