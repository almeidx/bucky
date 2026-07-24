import type { BucketSummary } from "../../../../shared/types.js";
import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";

const DEFAULT_BUCKET_CONTEXT_MENU_POSITION = 24;

interface PointerPosition {
  clientX: number;
  clientY: number;
}

interface AuxiliaryClick {
  button: number;
}

export function isBucketNewTabAuxClick(event: AuxiliaryClick): boolean {
  return event.button === 1;
}

export function bucketContextMenuPosition(
  position: PointerPosition,
): Pick<BucketContextMenuState, "x" | "y"> {
  return {
    x: position.clientX || DEFAULT_BUCKET_CONTEXT_MENU_POSITION,
    y: position.clientY || DEFAULT_BUCKET_CONTEXT_MENU_POSITION,
  };
}

export function bucketContextMenuState(
  bucket: BucketSummary,
  source: ConnectionDialogSource,
  position: PointerPosition,
): BucketContextMenuState {
  return {
    ...bucketContextMenuPosition(position),
    bucket,
    source,
    triggerId: bucket.name,
  };
}
