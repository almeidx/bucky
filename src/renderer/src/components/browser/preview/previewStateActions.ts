import type { MutableRefObject } from "react";
import type { PreviewResult } from "../../../../../shared/types.js";
import { isObjectKeyDeletedByRequest } from "../../../app/state/appCollectionState.js";
import type {
  ObjectDetailsUpdater,
  ObjectPreviewTarget,
} from "../../../state/objectDetailsStore.js";
import type { PreviewCancelState, PreviewRequestUpdater } from "./previewActionTypes.js";

interface PreviewStateActionsOptions {
  cancelPreviewRequest(requestId: string): Promise<void>;
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setPreviewTarget(update: ObjectDetailsUpdater<ObjectPreviewTarget>): void;
  setPreviewRequest(update: PreviewRequestUpdater): void;
}

export interface PreviewStateActions {
  clearDeletedPreviewState(keys: ReadonlySet<string>, prefixes: readonly string[]): void;
  renamePreviewKey(sourceKey: string, destinationKey: string): void;
}

export function createPreviewStateActions({
  cancelPreviewRequest,
  previewCancelRef,
  setPreview,
  setPreviewTarget,
  setPreviewRequest,
}: PreviewStateActionsOptions): PreviewStateActions {
  function clearDeletedPreviewState(keys: ReadonlySet<string>, prefixes: readonly string[]): void {
    setPreview((current) =>
      current && isObjectKeyDeletedByRequest(current.title, keys, prefixes) ? undefined : current,
    );
    setPreviewRequest((current) =>
      current && isObjectKeyDeletedByRequest(current.key, keys, prefixes) ? undefined : current,
    );
    setPreviewTarget((current) =>
      current && isObjectKeyDeletedByRequest(current.key, keys, prefixes) ? undefined : current,
    );
    if (
      previewCancelRef.current &&
      isObjectKeyDeletedByRequest(previewCancelRef.current.key, keys, prefixes)
    ) {
      const cancelState = previewCancelRef.current;
      cancelState.canceled = true;
      previewCancelRef.current = undefined;
      void cancelPreviewRequest(cancelState.requestId);
    }
  }

  function renamePreviewKey(sourceKey: string, destinationKey: string): void {
    setPreview((current) =>
      current?.title === sourceKey ? { ...current, title: destinationKey } : current,
    );
    setPreviewRequest((current) =>
      current?.key === sourceKey ? { ...current, key: destinationKey } : current,
    );
    setPreviewTarget((current) =>
      current?.key === sourceKey ? { ...current, key: destinationKey } : current,
    );
    if (previewCancelRef.current?.key === sourceKey) {
      previewCancelRef.current.key = destinationKey;
    }
  }

  return {
    clearDeletedPreviewState,
    renamePreviewKey,
  };
}
