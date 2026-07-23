import { Plus } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { SidebarGroupAction, SidebarGroupLabel } from "../ui/sidebar.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketSectionHeaderProps extends Pick<SidebarBucketActions, "onAddManualBucket"> {
  activeConnection?: ConnectionMetadata;
  countLabel: string;
}

export function SidebarBucketSectionHeader({
  activeConnection,
  countLabel,
  onAddManualBucket,
}: SidebarBucketSectionHeaderProps): ReactElement {
  return (
    <>
      <SidebarGroupLabel className="gap-2">
        <span>Buckets</span>
        <Badge variant="secondary">{countLabel}</Badge>
      </SidebarGroupLabel>
      {activeConnection && (
        <Tooltip>
          <TooltipTrigger
            render={
              <SidebarGroupAction
                aria-label="Add manual bucket"
                onClick={onAddManualBucket}
                type="button"
              />
            }
          >
            <Plus />
          </TooltipTrigger>
          <TooltipContent>Add manual bucket</TooltipContent>
        </Tooltip>
      )}
    </>
  );
}
