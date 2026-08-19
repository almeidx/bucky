import { connectionDialogSourceFromTab } from "../../utils/appHelpers.js";
import { createOpenBucketInNewTab } from "./sidebarBucketNewTabActions.js";
import {
  type SidebarBucketOpenActionOptions,
  type SidebarBucketOpenActions,
} from "./sidebarBucketOpenActionTypes.js";
import { bucketContextMenuState, isBucketNewTabAuxClick } from "./sidebarBucketOpenPointerState.js";
export type {
  SidebarBucketOpenActionOptions,
  SidebarBucketOpenActions,
  SidebarBucketOpenApi,
} from "./sidebarBucketOpenActionTypes.js";

export function createSidebarBucketOpenActions(
  options: SidebarBucketOpenActionOptions,
): SidebarBucketOpenActions {
  const openBucketInNewTab = createOpenBucketInNewTab(options);
  const openBucketContextMenu = createOpenBucketContextMenu(options);
  const openBucketFromAuxClick = createOpenBucketFromAuxClick(openBucketInNewTab);

  return { openBucketContextMenu, openBucketFromAuxClick, openBucketInNewTab };
}

export function createOpenBucketContextMenu({
  activeTab,
  showBucketContextMenu,
}: SidebarBucketOpenActionOptions): SidebarBucketOpenActions["openBucketContextMenu"] {
  return function openBucketContextMenu(bucket, position): void {
    const source = connectionDialogSourceFromTab(activeTab);
    if (!source) {
      return;
    }
    showBucketContextMenu(bucketContextMenuState(bucket, source, position));
  };
}

export function createOpenBucketFromAuxClick(
  openBucketInNewTab: SidebarBucketOpenActions["openBucketInNewTab"],
): SidebarBucketOpenActions["openBucketFromAuxClick"] {
  return function openBucketFromAuxClick(bucket, click): boolean {
    if (!isBucketNewTabAuxClick(click)) {
      return false;
    }
    void openBucketInNewTab(bucket);
    return true;
  };
}
