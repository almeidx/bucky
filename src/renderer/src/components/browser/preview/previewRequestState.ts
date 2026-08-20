import type { PreviewResult } from "../../../../../shared/types.js";
import { normalizedProviderError } from "../../../app/state/appErrorState.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type { PreviewCancelState } from "./previewActionTypes.js";

const PREVIEW_SELECTION_CHANGED_STATUS =
  "Preview selection changed. Select the object again to preview it.";

export function createPreviewCancelState(requestId: string, key: string): PreviewCancelState {
  return { requestId, key, canceled: false };
}

export function previewSelectionChangedObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: PREVIEW_SELECTION_CHANGED_STATUS,
  };
}

export function previewFailureResult(previewKey: string, error: unknown): PreviewResult {
  return {
    kind: "error",
    title: previewKey,
    bytesFetched: 0,
    message:
      normalizedProviderError(error)?.message ??
      (error instanceof Error ? error.message : "Preview failed."),
  };
}
