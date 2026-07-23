import { RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionMetadata,
} from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "../ui/sidebar.js";
import { SidebarBucketList } from "./SidebarBucketList.js";
import { SidebarBucketNotice } from "./SidebarBucketNotice.js";
import { SidebarBucketSectionHeader } from "./SidebarBucketSectionHeader.js";
import { buildSidebarBucketSectionModel } from "./sidebarBucketSectionModel.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketSectionProps extends SidebarBucketActions {
  activeConnection?: ConnectionMetadata;
  activeTab?: BrowseTabState;
  buckets: BucketSummary[];
  bucketListNotice?: BucketListNotice;
}

export function SidebarBucketSection({
  activeConnection,
  activeTab,
  buckets,
  bucketListNotice,
  onAddManualBucket,
  onBucketAuxClick,
  onBucketContextMenu,
  onChooseBucket,
  onRefreshBuckets,
}: SidebarBucketSectionProps): ReactElement {
  const model = buildSidebarBucketSectionModel({
    activeBucket: activeTab?.bucket,
    buckets,
    bucketListNotice,
    canRetryNotice: Boolean(activeConnection),
  });

  return (
    <SidebarGroup>
      <SidebarBucketSectionHeader
        activeConnection={activeConnection}
        countLabel={model.countLabel}
        onAddManualBucket={onAddManualBucket}
      />
      <SidebarGroupContent className="flex flex-col gap-2">
        {activeConnection && (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                aria-label="Refresh buckets"
                onClick={() => onRefreshBuckets(activeConnection)}
                type="button"
              >
                <RefreshCw />
                <span>Refresh buckets</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
        <SidebarBucketNotice
          activeConnection={activeConnection}
          notice={model.notice}
          onRefreshBuckets={onRefreshBuckets}
        />
        <SidebarBucketList
          buckets={buckets}
          rows={model.rows}
          onBucketAuxClick={onBucketAuxClick}
          onBucketContextMenu={onBucketContextMenu}
          onChooseBucket={onChooseBucket}
        />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
