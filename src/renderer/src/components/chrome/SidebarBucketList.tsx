import { Folder } from "lucide-react";
import { type KeyboardEvent, type ReactElement } from "react";
import { type BucketSummary } from "../../../../shared/types.js";
import { BucketContextMenuTrigger } from "../menus/BucketContextMenuTrigger.js";
import { BucketDropdownMenu } from "../menus/BucketDropdownMenu.js";
import {
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from "../ui/sidebar.js";
import { Spinner } from "../ui/spinner.js";
import { type SidebarBucketRowModel } from "./sidebarBucketRowModel.js";
import { buildSidebarRowDescriptionModel } from "./sidebarRowDescriptionModel.js";
import { type SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketListProps extends Pick<
  SidebarBucketActions,
  "onBucketAuxClick" | "onBucketContextMenu" | "onChooseBucket"
> {
  announceStatus?: boolean;
  buckets: BucketSummary[];
  loading: boolean;
  onBucketFocus(name: string): void;
  rows: SidebarBucketRowModel[];
}

export function SidebarBucketList({
  announceStatus = false,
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
              onOpenCurrentTab={() => {
                if (!bucket.opening) {
                  onChooseBucket(bucket.name);
                }
              }}
              trigger={(menuOpen) => (
                <SidebarMenuButton
                  aria-busy={bucket.opening || undefined}
                  aria-current={bucket.active ? "page" : undefined}
                  aria-describedby={description.ariaDescribedBy}
                  aria-keyshortcuts="Shift+F10"
                  aria-disabled={bucket.opening || undefined}
                  aria-label={`Open bucket ${bucket.name}`}
                  className="pr-20"
                  data-bucket-name={bucket.name}
                  isActive={bucket.active || menuOpen}
                  onAuxClick={(event) => onBucketAuxClick(bucket.name, event)}
                  onClick={() => {
                    if (!bucket.opening) {
                      onChooseBucket(bucket.name);
                    }
                  }}
                  onContextMenu={(event) => onBucketContextMenu(sourceBucket, event)}
                  onFocus={() => onBucketFocus(bucket.name)}
                  onKeyDown={openSidebarBucketContextMenuFromKeyboard}
                  size="lg"
                  type="button"
                >
                  {bucket.opening ? (
                    <Spinner aria-hidden="true" data-icon="inline-start" />
                  ) : (
                    <Folder />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col items-start">
                    <span className="w-full truncate">{bucket.name}</span>
                    {description.summary && (
                      <span className="w-full truncate" id={description.summary.id}>
                        {description.summary.text}
                      </span>
                    )}
                  </span>
                </SidebarMenuButton>
              )}
            />
            <BucketDropdownMenu bucket={sourceBucket} />
            <SidebarMenuBadge
              aria-live={announceStatus && bucket.opening ? "polite" : undefined}
              aria-label={`Bucket status: ${bucket.opening ? "opening" : sourceBucket.status}`}
              id={description.statusId}
              role={announceStatus && bucket.opening ? "status" : undefined}
            >
              {bucket.opening ? "Opening" : sourceBucket.status}
            </SidebarMenuBadge>
          </SidebarMenuItem>
        ) : undefined;
      })}
    </SidebarMenu>
  );
}

export function openSidebarBucketContextMenuFromKeyboard(
  event: KeyboardEvent<HTMLButtonElement>,
): boolean {
  if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) {
    return false;
  }
  event.preventDefault();
  event.stopPropagation();
  const bounds = event.currentTarget.getBoundingClientRect();
  event.currentTarget.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: Math.round(bounds.left + 24),
      clientY: Math.round(bounds.top + Math.min(bounds.height / 2, 24)),
    }),
  );
  return true;
}
