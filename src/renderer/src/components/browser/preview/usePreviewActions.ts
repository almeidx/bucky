import { useRef } from "react";
import type { BrowseTabState, PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import type { PreviewRequestState } from "../../../state/requestLifecycleStore.js";
import type { LoadObjectDetailsForLocation } from "../details/objectDetailsTypes.js";
import { createPreviewCancelActions } from "./previewCancelActions.js";
import { createPreviewRequestActions } from "./previewRequestActions.js";
import { createPreviewStateActions } from "./previewStateActions.js";
import type { PreviewApi, PreviewCancelState, PreviewRequests } from "./previewActionTypes.js";
export type { PreviewApi } from "./previewActionTypes.js";

type PreviewRequestUpdater =
  | PreviewRequestState
  | undefined
  | ((current: PreviewRequestState | undefined) => PreviewRequestState | undefined);

interface PreviewActionsOptions {
  activeTab?: BrowseTabState;
  api: PreviewApi;
  latestActiveTab(): BrowseTabState | undefined;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
  previewRequests: PreviewRequests;
  setObjectPage(update: ObjectPageUpdater): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setPreviewRequest(update: PreviewRequestUpdater): void;
}

export interface PreviewActions {
  cancelPreview(): void;
  clearDeletedPreviewState(keys: ReadonlySet<string>, prefixes: readonly string[]): void;
  closePreviewOverlay(): void;
  previewObject(key: string): Promise<void>;
  renamePreviewKey(sourceKey: string, destinationKey: string): void;
}

export function usePreviewActions({
  activeTab,
  api,
  latestActiveTab,
  loadObjectDetailsForLocation,
  previewRequests,
  setObjectPage,
  setPreview,
  setPreviewRequest,
}: PreviewActionsOptions): PreviewActions {
  const previewCancelRef = useRef<PreviewCancelState | undefined>(undefined);
  const { cancelPreview, cancelPreviewRequest, closePreviewOverlay } = createPreviewCancelActions({
    api,
    previewCancelRef,
    setObjectPage,
    setPreview,
    setPreviewRequest,
  });
  const { previewObject } = createPreviewRequestActions({
    activeTab,
    api,
    latestActiveTab,
    loadObjectDetailsForLocation,
    previewCancelRef,
    previewRequests,
    setObjectPage,
    setPreview,
    setPreviewRequest,
  });
  const { clearDeletedPreviewState, renamePreviewKey } = createPreviewStateActions({
    cancelPreviewRequest,
    previewCancelRef,
    setPreview,
    setPreviewRequest,
  });

  return {
    cancelPreview,
    clearDeletedPreviewState,
    closePreviewOverlay,
    previewObject,
    renamePreviewKey,
  };
}
