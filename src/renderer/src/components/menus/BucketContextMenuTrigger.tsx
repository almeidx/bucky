import { useEffect, useRef, type ReactElement } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import { useBucketContextMenu } from "../../state/contextMenuStore.js";
import { useOptionalAppContextMenuLayer } from "./AppContextMenuLayer.js";
import { bindBucketContextMenuActions } from "./appContextMenuBindings.js";
import { BucketContextMenuItems } from "./BucketContextMenu.js";
import { buildBucketContextMenuModel } from "./bucketContextMenuModel.js";
import { ContextMenuTargetFrame } from "./ContextMenuTargetFrame.js";

export function BucketContextMenuTrigger({
  bucket,
  onOpenCurrentTab,
  trigger,
}: {
  bucket: BucketSummary;
  onOpenCurrentTab(): void;
  trigger: ReactElement;
}): ReactElement {
  const bucketContextMenu = useBucketContextMenu();
  const layer = useOptionalAppContextMenuLayer();
  const afterDismissalActionRef = useRef<(() => void) | undefined>(undefined);
  const ownsOpenMenu = Boolean(layer && bucketContextMenu?.triggerId === bucket.name);
  const closeBucketContextMenu = layer?.closeBucketContextMenu;

  useEffect(() => {
    if (!ownsOpenMenu || !closeBucketContextMenu) {
      return;
    }
    return closeBucketContextMenu;
  }, [closeBucketContextMenu, ownsOpenMenu]);

  if (!layer) {
    return trigger;
  }
  const menuBucket = ownsOpenMenu && bucketContextMenu ? bucketContextMenu.bucket : bucket;

  return (
    <ContextMenuTargetFrame
      ariaLabel="Bucket actions"
      open={ownsOpenMenu}
      trigger={trigger}
      onOpenChange={(open) => {
        if (!open && ownsOpenMenu) {
          layer.closeBucketContextMenu();
        }
      }}
      onOpenChangeComplete={(open) => {
        if (!open) {
          const action = afterDismissalActionRef.current;
          afterDismissalActionRef.current = undefined;
          action?.();
        }
      }}
    >
      <BucketContextMenuItems
        model={buildBucketContextMenuModel(menuBucket)}
        runAfterDismissal={(action) => {
          afterDismissalActionRef.current = action;
        }}
        {...bindBucketContextMenuActions({ ...layer, chooseBucket: onOpenCurrentTab })}
      />
    </ContextMenuTargetFrame>
  );
}
