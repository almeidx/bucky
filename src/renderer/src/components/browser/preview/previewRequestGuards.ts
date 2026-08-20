import type { MutableRefObject } from "react";
import type { BrowseTabState } from "../../../../../shared/types.js";
import { isActiveDialogSource } from "../../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { PreviewCancelState } from "./previewActionTypes.js";

export function isCurrentPreviewRequest(
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>,
  cancelState: PreviewCancelState,
): boolean {
  return previewCancelRef.current?.requestId === cancelState.requestId;
}

export function shouldApplyPreviewResult({
  cancelState,
  latestActiveTab,
  previewCancelRef,
  source,
}: {
  cancelState: PreviewCancelState;
  latestActiveTab(): BrowseTabState | undefined;
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>;
  source: DialogSource;
}): boolean {
  return (
    isCurrentPreviewRequest(previewCancelRef, cancelState) &&
    !cancelState.canceled &&
    isActiveDialogSource(latestActiveTab(), source)
  );
}
