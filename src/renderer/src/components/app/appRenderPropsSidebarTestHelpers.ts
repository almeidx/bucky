import { vi } from "vitest";
import type { SidebarProps } from "./appRenderPropsTestTypes.js";

export function sidebarProps(): SidebarProps {
  return {
    onAddManualBucket: vi.fn<SidebarProps["onAddManualBucket"]>(),
    onBucketAuxClick: vi.fn<SidebarProps["onBucketAuxClick"]>(),
    onBucketContextMenu: vi.fn<SidebarProps["onBucketContextMenu"]>(),
    onChooseBucket: vi.fn<SidebarProps["onChooseBucket"]>(),
    onEditConnection: vi.fn<SidebarProps["onEditConnection"]>(),
    onNewConnection: vi.fn<SidebarProps["onNewConnection"]>(),
    onRefreshBuckets: vi.fn<SidebarProps["onRefreshBuckets"]>(),
    onSelectConnection: vi.fn<SidebarProps["onSelectConnection"]>(),
  };
}
