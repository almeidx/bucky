import { createOpenBucketInNewTab } from "./sidebarBucketNewTabActions.js";
import {
  createOpenBucketContextMenu,
  createOpenBucketFromAuxClick,
} from "./sidebarBucketPointerActions.js";
import type {
  SidebarBucketOpenActionOptions,
  SidebarBucketOpenActions,
} from "./sidebarBucketOpenActionTypes.js";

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
