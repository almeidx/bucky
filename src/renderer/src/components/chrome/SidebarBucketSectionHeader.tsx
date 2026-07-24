import { Ellipsis, Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { SidebarGroupAction, SidebarGroupLabel } from "../ui/sidebar.js";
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
    <>
      <SidebarGroupLabel className="gap-2">
        <span>Buckets</span>
        <Badge aria-label={`Bucket count: ${countLabel}`} variant="secondary">
          {countLabel}
        </Badge>
      </SidebarGroupLabel>
      {activeConnection && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<SidebarGroupAction aria-label="Bucket actions" type="button" />}
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Bucket actions</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => onRefreshBuckets(activeConnection)}>
                <RefreshCw />
                Refresh buckets
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onAddManualBucket}>
                <Plus />
                Add manual bucket
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
