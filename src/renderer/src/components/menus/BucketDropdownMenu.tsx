import { Ellipsis } from "lucide-react";
import { Fragment, type ReactElement } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { SidebarMenuAction } from "../ui/sidebar.js";
import { useOptionalAppContextMenuLayer } from "./AppContextMenuLayer.js";
import { bucketContextMenuAction } from "./bucketContextMenuActions.js";
import { buildBucketContextMenuModel } from "./bucketContextMenuModel.js";
import { BucketContextMenuItemIcon } from "./BucketContextMenuItemIcon.js";

export function BucketDropdownMenu({ bucket }: { bucket: BucketSummary }): ReactElement | null {
  const activeTab = useRendererActiveTab();
  const layer = useOptionalAppContextMenuLayer();
  if (!activeTab?.connectionId || !layer) {
    return null;
  }
  const source = { connectionId: activeTab.connectionId, tabId: activeTab.id };
  const model = buildBucketContextMenuModel(bucket);
  const actions = {
    onCopyName: () => void layer.copyText("Copy bucket name", bucket.name, source),
    onDelete: () => layer.requestDeleteBucket(bucket, source),
    onOpen: () => void layer.chooseBucket(bucket.name),
    onOpenNewTab: () => void layer.openBucketInNewTab(bucket.name),
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuAction
            aria-label={`Actions for bucket ${bucket.name}`}
            className="right-14"
            data-bucket-action-name={bucket.name}
            type="button"
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {model.groups.map((group, index) => (
          <Fragment key={group.id}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              {index === 0 && <DropdownMenuLabel>Bucket actions</DropdownMenuLabel>}
              {group.items.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  className="whitespace-nowrap"
                  variant={item.id === "delete-provider" ? "destructive" : "default"}
                  onClick={bucketContextMenuAction(item, actions)}
                >
                  <BucketContextMenuItemIcon item={item} />
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
