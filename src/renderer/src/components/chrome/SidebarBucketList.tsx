import { Folder } from "lucide-react";
import type { ReactElement } from "react";
import {
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from "#components/ui/sidebar";
import type { BucketSummary } from "../../../../shared/types.js";
import { BucketContextMenuTrigger } from "../menus/BucketContextMenuTrigger.js";
import { openSidebarBucketContextMenuFromKeyboard } from "./sidebarBucketKeyboardActions.js";
import type { SidebarBucketRowModel } from "./sidebarBucketRowModel.js";
import { buildSidebarRowDescriptionModel } from "./sidebarRowDescriptionModel.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketListProps extends Pick<
  SidebarBucketActions,
  "onBucketAuxClick" | "onBucketContextMenu" | "onChooseBucket"
> {
  buckets: BucketSummary[];
  loading: boolean;
  onBucketFocus(name: string): void;
  rows: SidebarBucketRowModel[];
}

export function SidebarBucketList({
  buckets,
  loading,
  onBucketFocus,
  rows,
  onBucketAuxClick,
  onBucketContextMenu,
  onChooseBucket,
}: SidebarBucketListProps): ReactElement {
  const showSkeletons = loading && rows.length === 0;

  if (showSkeletons) {
    return (
      <SidebarMenu aria-hidden="true">
        {["first", "second", "third"].map((key) => (
          <SidebarMenuItem key={key}>
            <SidebarMenuSkeleton className="h-12" showIcon />
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    );
  }

  return (
    <SidebarMenu aria-label="Buckets">
      {rows.map((bucket) => {
        const sourceBucket = buckets.find((item) => item.name === bucket.name);
        const description = buildSidebarRowDescriptionModel("bucket", bucket.name, [
          bucket.statusSummary,
          bucket.errorDetail,
        ]);
        return sourceBucket ? (
          <SidebarMenuItem key={bucket.name}>
            <BucketContextMenuTrigger
              bucket={sourceBucket}
              trigger={
                <SidebarMenuButton
                  aria-current={bucket.active ? "page" : undefined}
                  aria-describedby={description.ariaDescribedBy}
                  aria-keyshortcuts="Shift+F10"
                  aria-label={`Open bucket ${bucket.name}`}
                  className="pr-20"
                  data-bucket-name={bucket.name}
                  isActive={bucket.active}
                  onAuxClick={(event) => onBucketAuxClick(bucket.name, event)}
                  onClick={() => onChooseBucket(bucket.name)}
                  onContextMenu={(event) => onBucketContextMenu(sourceBucket, event)}
                  onFocus={() => onBucketFocus(bucket.name)}
                  onKeyDown={openSidebarBucketContextMenuFromKeyboard}
                  size="lg"
                  type="button"
                >
                  <Folder />
                  <span className="flex min-w-0 flex-1 flex-col items-start">
                    <span className="w-full truncate">{bucket.name}</span>
                    {description.summary && (
                      <span className="w-full truncate" id={description.summary.id}>
                        {description.summary.text}
                      </span>
                    )}
                  </span>
                </SidebarMenuButton>
              }
            />
            <SidebarMenuBadge
              aria-label={`Bucket status: ${sourceBucket.status}`}
              id={description.statusId}
            >
              {sourceBucket.status}
            </SidebarMenuBadge>
          </SidebarMenuItem>
        ) : undefined;
      })}
    </SidebarMenu>
  );
}
