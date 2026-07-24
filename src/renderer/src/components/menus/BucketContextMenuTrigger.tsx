import { useRef, type ReactElement } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import { useBucketContextMenu } from "../../state/contextMenuStore.js";
import { useOptionalAppContextMenuLayer } from "./AppContextMenuLayer.js";
import { bindBucketContextMenuActions } from "./appContextMenuBindings.js";
import { BucketContextMenuItems } from "./BucketContextMenu.js";
import { buildBucketContextMenuModel } from "./bucketContextMenuModel.js";
import { ContextMenuTargetFrame } from "./ContextMenuTargetFrame.js";

export function BucketContextMenuTrigger({
  bucket,
  trigger,
}: {
  bucket: BucketSummary;
  trigger: ReactElement;
}): ReactElement {
  const bucketContextMenu = useBucketContextMenu();
  const layer = useOptionalAppContextMenuLayer();
  const afterDismissalActionRef = useRef<(() => void) | undefined>(undefined);
  if (!layer) {
    return trigger;
  }
  const ownsOpenMenu = bucketContextMenu?.triggerId === bucket.name;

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
        model={buildBucketContextMenuModel(ownsOpenMenu ? bucketContextMenu.bucket : bucket)}
        runAfterDismissal={(action) => {
          afterDismissalActionRef.current = action;
        }}
        {...bindBucketContextMenuActions(layer)}
      />
    </ContextMenuTargetFrame>
  );
}
