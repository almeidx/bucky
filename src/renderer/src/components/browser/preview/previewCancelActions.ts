import type { MutableRefObject } from "react";
import type { PreviewResult } from "../../../../../shared/types.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import type {
  PreviewApi,
  PreviewCancelState,
  PreviewRequestUpdater,
} from "./previewActionTypes.js";

interface PreviewCancelActionsOptions {
  api: Pick<PreviewApi, "cancelPreviewRequest">;
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>;
  setObjectPage(update: ObjectPageUpdater): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setPreviewRequest(update: PreviewRequestUpdater): void;
}

export interface PreviewCancelActions {
  cancelPreview(): void;
  cancelPreviewRequest(requestId: string): Promise<void>;
  closePreviewOverlay(): void;
}

export function createPreviewCancelActions({
  api,
  previewCancelRef,
  setObjectPage,
  setPreview,
  setPreviewRequest,
}: PreviewCancelActionsOptions): PreviewCancelActions {
  function cancelPreview(): void {
    const cancelState = previewCancelRef.current;
    if (!cancelState) {
      return;
    }
    cancelState.canceled = true;
    void cancelPreviewRequest(cancelState.requestId);
    setPreviewRequest((current) => (current ? { ...current, canceling: true } : current));
    setPreview({
      kind: "error",
      title: cancelState.key,
      bytesFetched: 0,
      message: "Preview canceled.",
    });
  }

  async function cancelPreviewRequest(requestId: string): Promise<void> {
    try {
      await api.cancelPreviewRequest(requestId);
    } catch (error) {
      setObjectPage((current) => ({
        ...current,
        status: `Cancel preview failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  function closePreviewOverlay(): void {
    const cancelState = previewCancelRef.current;
    if (cancelState) {
      cancelState.canceled = true;
      previewCancelRef.current = undefined;
      void cancelPreviewRequest(cancelState.requestId);
    }
    setPreviewRequest(undefined);
    setPreview(undefined);
  }

  return { cancelPreview, cancelPreviewRequest, closePreviewOverlay };
}
