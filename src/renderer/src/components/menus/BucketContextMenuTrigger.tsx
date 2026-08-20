import { useEffect, useRef, type ReactElement } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import {
  closeBucketContextMenuForTrigger,
  useBucketContextMenu,
} from "../../state/contextMenuStore.js";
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
  trigger: ReactElement | ((menuOpen: boolean) => ReactElement);
}): ReactElement {
  const bucketContextMenu = useBucketContextMenu();
  const layer = useOptionalAppContextMenuLayer();
  const afterDismissalActionRef = useRef<(() => void) | undefined>(undefined);
  const ownsOpenMenu = Boolean(layer && bucketContextMenu?.triggerId === bucket.name);

  useEffect(() => {
    if (!ownsOpenMenu || !bucketContextMenu) {
      return;
    }
    const { source, triggerId } = bucketContextMenu;
    if (!triggerId) {
      return;
    }
    return () => closeBucketContextMenuForTrigger(triggerId, source);
  }, [bucketContextMenu, ownsOpenMenu]);

  const renderedTrigger = typeof trigger === "function" ? trigger(ownsOpenMenu) : trigger;
  if (!layer) {
    return typeof trigger === "function" ? trigger(false) : trigger;
  }
  const menuBucket = ownsOpenMenu && bucketContextMenu ? bucketContextMenu.bucket : bucket;

  return (
    <ContextMenuTargetFrame
      ariaLabel={`Bucket actions for ${bucket.name}`}
      open={ownsOpenMenu}
      trigger={renderedTrigger}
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
        {...bindBucketContextMenuActions(
          { ...layer, chooseBucket: onOpenCurrentTab },
          ownsOpenMenu ? bucketContextMenu : undefined,
        )}
      />
    </ContextMenuTargetFrame>
  );
}
