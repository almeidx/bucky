import { parentPrefixFor } from "../../../../shared/modelPathHelpers.js";
import type { BrowseLocation, BrowseTabState } from "../../../../shared/types.js";
import type { PageListRequestState } from "../../state/requestLifecycleStore.js";

export interface WorkspaceToolbarModel {
  backButton: WorkspaceToolbarButtonModel;
  filterText: string;
  forwardButton: WorkspaceToolbarButtonModel;
  inspectorButton: WorkspaceToolbarToggleButtonModel;
  createButton: WorkspaceToolbarButtonModel;
  pathContextKey?: BrowseTabState["id"];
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
  busy: boolean;
  cancelable: boolean;
}

export interface WorkspaceToolbarModelOptions {
  activeTab?: BrowseTabState;
  inspectorOpen: boolean;
  pageListRequest?: PageListRequestState;
  transferDrawerOpen: boolean;
}

const MAX_NAVIGATION_DESTINATION_LABEL_LENGTH = 64;

export function buildWorkspaceToolbarModel({
  activeTab,
  inspectorOpen,
  pageListRequest,
  transferDrawerOpen,
}: WorkspaceToolbarModelOptions): WorkspaceToolbarModel {
  const refreshRequest = pageListRequest?.kind === "refresh" ? pageListRequest : undefined;
  const refreshCancelable = Boolean(
    refreshRequest && !refreshRequest.allowRefreshSupersession && !refreshRequest.canceling,
  );

  return {
    backButton: {
      ariaLabel: "Back",
      disabled: !usableHistoryDestination(activeTab, "back"),
      tooltip: historyNavigationTooltip(activeTab, "back"),
    },
    filterText: activeTab?.filterText ?? "",
    forwardButton: {
      ariaLabel: "Forward",
      disabled: !usableHistoryDestination(activeTab, "forward"),
      tooltip: historyNavigationTooltip(activeTab, "forward"),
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
    pathContextKey: activeTab?.id,
    pathValue: activeTab?.prefix ?? "",
    refreshButton: {
      ariaLabel: refreshRequest?.canceling
        ? "Canceling refresh"
        : refreshCancelable
          ? "Cancel refresh"
          : "Refresh objects",
      busy: Boolean(refreshRequest),
      cancelable: refreshCancelable,
      disabled: Boolean(refreshRequest?.canceling),
      tooltip: refreshRequest?.canceling
        ? "Canceling refresh"
        : refreshCancelable
          ? "Cancel refresh"
          : "Refresh objects",
    },
    transferButton: toggleButtonModel(
      transferDrawerOpen ? "Hide activity" : "Show activity",
      transferDrawerOpen,
    ),
    upButton: {
      ariaLabel: "Up one level",
      disabled: !activeTab?.connectionId || !activeTab.bucket || !activeTab.prefix,
      tooltip: upNavigationTooltip(activeTab),
    },
    uploadButton: {
      ariaLabel: "Upload files or folders",
      disabled: !activeTab?.connectionId || !activeTab.bucket,
      tooltip: "Upload files or folders",
    },
  };
}

function historyNavigationTooltip(
  activeTab: BrowseTabState | undefined,
  direction: "back" | "forward",
): string {
  const destination = usableHistoryDestination(activeTab, direction);
  if (!destination) {
    return direction === "back" ? "No previous location" : "No next location";
  }
  return `${direction === "back" ? "Back" : "Forward"} to ${navigationDestinationLabel(
    activeTab,
    destination.bucket,
    destination.prefix,
  )}`;
}

function upNavigationTooltip(activeTab: BrowseTabState | undefined): string {
  if (!activeTab?.connectionId) {
    return "No location selected";
  }
  if (!activeTab.bucket) {
    return "Choose a bucket first";
  }
  if (!activeTab.prefix) {
    return "At bucket root";
  }
  return `Up to ${navigationDestinationLabel(
    activeTab,
    activeTab.bucket,
    parentPrefixFor(activeTab.prefix),
  )}`;
}

function navigationDestinationLabel(
  activeTab: BrowseTabState | undefined,
  bucket: string | undefined,
  prefix: string,
): string {
  let label: string;
  if (bucket && bucket !== activeTab?.bucket) {
    label = `s3://${bucket}/${prefix}`;
  } else {
    label = prefix || "bucket root";
  }
  if (label.length <= MAX_NAVIGATION_DESTINATION_LABEL_LENGTH) {
    return label;
  }
  const tailLength = Math.floor(MAX_NAVIGATION_DESTINATION_LABEL_LENGTH / 2);
  const headLength = MAX_NAVIGATION_DESTINATION_LABEL_LENGTH - tailLength - 1;
  return `${label.slice(0, headLength)}…${label.slice(-tailLength)}`;
}

function usableHistoryDestination(
  activeTab: BrowseTabState | undefined,
  direction: "back" | "forward",
): BrowseLocation | undefined {
  if (!activeTab?.connectionId || !activeTab.bucket) {
    return undefined;
  }
  const history = direction === "back" ? activeTab.historyBack : activeTab.historyForward;
  const destination = history?.at(-1);
  return destination?.connectionId && destination.bucket ? destination : undefined;
}

function toggleButtonModel(ariaLabel: string, pressed: boolean): WorkspaceToolbarToggleButtonModel {
  return {
    ariaLabel,
    disabled: false,
    pressed,
    tooltip: ariaLabel,
  };
}
