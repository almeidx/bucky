import { Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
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
        <Badge variant="secondary">{countLabel}</Badge>
      </span>
      {activeConnection && (
        <div className="section-actions">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="Add manual bucket"
                  onClick={onAddManualBucket}
                  size="icon"
                  title="Add manual bucket"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <Plus data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>Add manual bucket</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="Refresh buckets"
                  onClick={() => onRefreshBuckets(activeConnection)}
                  size="icon"
                  title="Refresh buckets"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <RefreshCw data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>Refresh buckets</TooltipContent>
          </Tooltip>
        </div>
      )}
    </div>
  );
}
