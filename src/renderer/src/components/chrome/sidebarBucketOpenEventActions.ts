import type { MouseEvent } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import type { SidebarBucketOpenActions as SidebarBucketOpenActionContract } from "./sidebarBucketOpenActionTypes.js";

export interface SidebarBucketOpenEventActions {
  openBucketContextMenu(bucket: BucketSummary, event: MouseEvent): void;
  openBucketFromAuxClick(bucket: string, event: MouseEvent): void;
}

export function createSidebarBucketOpenEventActions(
  actions: SidebarBucketOpenActionContract,
): SidebarBucketOpenEventActions {
  return {
    openBucketContextMenu(bucket, event): void {
      const target = event.currentTarget;
      if (typeof HTMLElement !== "undefined" && target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
      }
      stopBucketOpenEvent(event);
      actions.openBucketContextMenu(bucket, event);
    },
    openBucketFromAuxClick(bucket, event): void {
      if (actions.openBucketFromAuxClick(bucket, event)) {
        stopBucketOpenEvent(event);
      }
    },
  };
}

function stopBucketOpenEvent(event: MouseEvent): void {
  event.preventDefault();
  event.stopPropagation();
}
