import { Folder } from "lucide-react";
import type { ReactElement } from "react";
import {
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "#components/ui/sidebar";
import type { BucketSummary } from "../../../../shared/types.js";
import type { SidebarBucketRowModel } from "./sidebarBucketRowModel.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketListProps extends Pick<
  SidebarBucketActions,
  "onBucketAuxClick" | "onBucketContextMenu" | "onChooseBucket"
> {
  buckets: BucketSummary[];
  rows: SidebarBucketRowModel[];
}

export function SidebarBucketList({
  buckets,
  rows,
  onBucketAuxClick,
  onBucketContextMenu,
  onChooseBucket,
}: SidebarBucketListProps): ReactElement {
  return (
    <SidebarMenu>
      {rows.map((bucket) => {
        const sourceBucket = buckets.find((item) => item.name === bucket.name);
        return sourceBucket ? (
          <SidebarMenuItem key={bucket.name}>
            <SidebarMenuButton
              aria-current={bucket.active ? "page" : undefined}
              aria-label={`Open bucket ${bucket.name}`}
              isActive={bucket.active}
              onAuxClick={(event) => onBucketAuxClick(bucket.name, event)}
              onClick={() => onChooseBucket(bucket.name)}
              onContextMenu={(event) => onBucketContextMenu(sourceBucket, event)}
              size="lg"
              type="button"
            >
              <Folder />
              <span className="flex min-w-0 flex-1 flex-col items-start">
                <span className="w-full truncate">{bucket.name}</span>
                {(bucket.statusSummary || bucket.errorDetail) && (
                  <span className="w-full truncate">
                    {[bucket.statusSummary, bucket.errorDetail].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
            </SidebarMenuButton>
            <SidebarMenuBadge aria-label={`Bucket status: ${sourceBucket.status}`}>
              {sourceBucket.status}
            </SidebarMenuBadge>
          </SidebarMenuItem>
        ) : undefined;
      })}
    </SidebarMenu>
  );
}
