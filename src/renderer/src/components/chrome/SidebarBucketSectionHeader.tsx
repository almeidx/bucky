import { Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketSectionHeaderProps extends Pick<
  SidebarBucketActions,
  "onAddManualBucket" | "onRefreshBuckets"
> {
  activeConnection?: ConnectionMetadata;
  countLabel: string;
}

export function SidebarBucketSectionHeader({
  activeConnection,
  countLabel,
  onAddManualBucket,
  onRefreshBuckets,
}: SidebarBucketSectionHeaderProps): ReactElement {
  return (
    <div className="section-title">
      <span className="section-heading">
        <span>Buckets</span>
        <span className="section-count">{countLabel}</span>
      </span>
      {activeConnection && (
        <div className="section-actions">
          <AppButton
            aria-label="Add manual bucket"
            className="icon-button"
            onClick={onAddManualBucket}
            title="Add manual bucket"
          >
            <Plus />
          </AppButton>
          <AppButton
            aria-label="Refresh buckets"
            className="icon-button"
            onClick={() => onRefreshBuckets(activeConnection)}
            title="Refresh buckets"
          >
            <RefreshCw />
          </AppButton>
        </div>
      )}
    </div>
  );
}
