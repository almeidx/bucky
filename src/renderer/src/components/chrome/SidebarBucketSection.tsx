import { type ReactElement, useLayoutEffect, useRef } from "react";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionMetadata,
} from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import { SidebarGroup, SidebarGroupContent } from "../ui/sidebar.js";
import { SidebarBucketEmptyState } from "./SidebarBucketEmptyState.js";
import { SidebarBucketList } from "./SidebarBucketList.js";
import { SidebarBucketNotice } from "./SidebarBucketNotice.js";
import { SidebarBucketSectionHeader } from "./SidebarBucketSectionHeader.js";
import { focusBucketListFallback } from "./sidebarBucketFocus.js";
import { buildSidebarBucketSectionModel } from "./sidebarBucketSectionModel.js";
import type { SidebarBucketActions, SidebarConnectionActions } from "./sidebarTypes.js";
import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription } from "../ui/alert.js";

interface SidebarBucketSectionProps
  extends SidebarBucketActions, Pick<SidebarConnectionActions, "onEditConnection"> {
  activeConnection?: ConnectionMetadata;
  activeTab?: BrowseTabState;
  announceStatus?: boolean;
  buckets: BucketSummary[];
  bucketListNotice?: BucketListNotice;
  bucketSelectionStatus?: string;
  openingBucket?: string;
}

export function SidebarBucketSection({
  activeConnection,
  activeTab,
  announceStatus = false,
  buckets,
  bucketListNotice,
  bucketSelectionStatus,
  openingBucket,
  onAddManualBucket,
  onBucketAuxClick,
  onBucketContextMenu,
  onChooseBucket,
  onEditConnection,
  onRefreshBuckets,
}: SidebarBucketSectionProps): ReactElement {
  const focusedBucketRef = useRef<string | undefined>(undefined);
  const model = buildSidebarBucketSectionModel({
    activeBucket: activeTab?.bucket,
    buckets,
    bucketListNotice,
    canRetryNotice: Boolean(activeConnection),
    openingBucket,
  });

  useLayoutEffect(() => {
    const focusedBucket = focusedBucketRef.current;
    if (!focusedBucket || model.rows.some((bucket) => bucket.name === focusedBucket)) {
      return;
    }
    focusedBucketRef.current = undefined;
    const activeElement = document.activeElement;
    if (!activeElement || activeElement === document.body || !activeElement.isConnected) {
      focusBucketListFallback();
    }
  }, [model.rows]);

  return (
    <SidebarGroup>
      <SidebarBucketSectionHeader
        activeConnection={activeConnection}
        announceCount={model.announceCount}
        countLabel={model.countLabel}
        refreshing={model.refreshing}
        onAddManualBucket={onAddManualBucket}
        onRefreshBuckets={onRefreshBuckets}
      />
      <SidebarGroupContent className="flex flex-col gap-2">
        <SidebarBucketNotice
          activeConnection={activeConnection}
          notice={model.notice}
          onAddManualBucket={onAddManualBucket}
          onEditConnection={onEditConnection}
          onRefreshBuckets={onRefreshBuckets}
        />
        {bucketSelectionStatus && (
          <output aria-label="Bucket selection status" aria-live="polite">
            <Alert role="presentation" variant="destructive">
              <AlertTriangle aria-hidden="true" />
              <AlertDescription>{bucketSelectionStatus}</AlertDescription>
            </Alert>
          </output>
        )}
        {model.showEmpty && activeConnection ? (
          <SidebarBucketEmptyState
            activeConnection={activeConnection}
            onAddManualBucket={onAddManualBucket}
            onRefreshBuckets={onRefreshBuckets}
          />
        ) : (
          <SidebarBucketList
            announceStatus={announceStatus}
            buckets={buckets}
            loading={model.notice?.kind === "loading"}
            onBucketFocus={(name) => {
              focusedBucketRef.current = name;
            }}
            rows={model.rows}
            onBucketAuxClick={onBucketAuxClick}
            onBucketContextMenu={onBucketContextMenu}
            onChooseBucket={onChooseBucket}
          />
        )}
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
