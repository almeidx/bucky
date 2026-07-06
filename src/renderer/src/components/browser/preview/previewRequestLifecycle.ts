import type { MutableRefObject } from "react";
import type { PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type {
  PreviewCancelState,
  PreviewRequests,
  PreviewRequestUpdater,
} from "./previewActionTypes.js";
import { isCurrentPreviewRequest } from "./previewRequestGuards.js";
import { createPreviewCancelState } from "./previewRequestState.js";

interface BeginPreviewRequestOptions {
  key: string;
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>;
  previewRequests: PreviewRequests;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setPreviewRequest(update: PreviewRequestUpdater): void;
}

interface FinishPreviewRequestOptions {
  cancelState: PreviewCancelState;
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>;
  setPreviewRequest(update: PreviewRequestUpdater): void;
}

export function beginPreviewRequest({
  key,
  previewCancelRef,
  previewRequests,
  setPreview,
  setPreviewRequest,
}: BeginPreviewRequestOptions): PreviewCancelState {
  const requestId = previewRequests.nextPreviewRequestId();
  const cancelState = createPreviewCancelState(requestId, key);
  previewCancelRef.current = cancelState;
  setPreview(undefined);
  setPreviewRequest({ requestId, key, canceling: false });
  return cancelState;
}

export function finishPreviewRequestIfCurrent({
  cancelState,
  previewCancelRef,
  setPreviewRequest,
}: FinishPreviewRequestOptions): void {
  if (!isCurrentPreviewRequest(previewCancelRef, cancelState)) {
    return;
  }
  previewCancelRef.current = undefined;
  setPreviewRequest(undefined);
}
