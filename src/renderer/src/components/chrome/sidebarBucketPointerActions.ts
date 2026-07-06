import { connectionDialogSourceFromTab } from "../../utils/appHelpers.js";
import { bucketContextMenuState, isBucketNewTabAuxClick } from "./sidebarBucketOpenPointerState.js";
import type {
  SidebarBucketOpenActionOptions,
  SidebarBucketOpenActions,
} from "./sidebarBucketOpenActionTypes.js";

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
