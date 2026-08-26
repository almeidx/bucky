import type { MutableRefObject } from "react";
import type { BrowseTabState, PreviewResult } from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type {
  ObjectDetailsUpdater,
  ObjectPreviewTarget,
} from "../../../state/objectDetailsStore.js";
import type {
  PreviewApi,
  PreviewCancelState,
  PreviewRequests,
  PreviewRequestUpdater,
} from "./previewActionTypes.js";
import { beginPreviewRequest, finishPreviewRequestIfCurrent } from "./previewRequestLifecycle.js";
import { shouldApplyPreviewResult } from "./previewRequestGuards.js";
import { previewFailureResult } from "./previewRequestState.js";

export interface PreviewRequestRunnerOptions {
  api: Pick<PreviewApi, "preview">;
  latestActiveTab(): BrowseTabState | undefined;
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>;
  previewRequests: PreviewRequests;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setPreviewTarget(update: ObjectDetailsUpdater<ObjectPreviewTarget>): void;
  setPreviewRequest(update: PreviewRequestUpdater): void;
}

export async function runPreviewRequest(
  previewKey: string,
  source: DialogSource,
  {
    api,
    latestActiveTab,
    previewCancelRef,
    previewRequests,
    setPreview,
    setPreviewTarget,
    setPreviewRequest,
  }: PreviewRequestRunnerOptions,
): Promise<void> {
  const cancelState = beginPreviewRequest({
    key: previewKey,
    previewCancelRef,
    previewRequests,
    setPreview,
    setPreviewTarget,
    setPreviewRequest,
    source,
  });
  try {
    const result = await api.preview({
      connectionId: source.connectionId,
      bucket: source.bucket,
      key: previewKey,
      requestId: cancelState.requestId,
    });
    if (shouldApplyPreviewResult({ cancelState, latestActiveTab, previewCancelRef, source })) {
      setPreview(result);
    }
  } catch (error) {
    if (shouldApplyPreviewResult({ cancelState, latestActiveTab, previewCancelRef, source })) {
      setPreview(previewFailureResult(previewKey, error));
    }
  } finally {
    finishPreviewRequestIfCurrent({ cancelState, previewCancelRef, setPreviewRequest });
  }
}
