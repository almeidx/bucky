import type { MutableRefObject } from "react";
import type { BrowseTabState, PreviewResult } from "../../../../../shared/types.js";
import { isActiveDialogSource } from "../../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type {
  ObjectDetailsUpdater,
  ObjectPreviewTarget,
} from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import type { LoadObjectDetailsForLocation } from "../details/objectDetailsTypes.js";
import type {
  PreviewApi,
  PreviewCancelState,
  PreviewRequests,
  PreviewRequestUpdater,
} from "./previewActionTypes.js";
import { runPreviewRequest } from "./previewRequestRunner.js";
import { previewSelectionChangedObjectPage } from "./previewRequestState.js";

interface PreviewRequestActionsOptions {
  api: Pick<PreviewApi, "preview">;
  latestActiveTab(): BrowseTabState | undefined;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
  previewCancelRef: MutableRefObject<PreviewCancelState | undefined>;
  previewRequests: PreviewRequests;
  setObjectPage(update: ObjectPageUpdater): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setPreviewTarget(update: ObjectDetailsUpdater<ObjectPreviewTarget>): void;
  setPreviewRequest(update: PreviewRequestUpdater): void;
}

export interface PreviewRequestActions {
  previewObject(key: string): Promise<void>;
}

export function createPreviewRequestActions({
  api,
  latestActiveTab,
  loadObjectDetailsForLocation,
  previewCancelRef,
  previewRequests,
  setObjectPage,
  setPreview,
  setPreviewTarget,
  setPreviewRequest,
}: PreviewRequestActionsOptions): PreviewRequestActions {
  async function previewObject(key: string): Promise<void> {
    const source = dialogSourceFromTab(latestActiveTab());
    if (!source) {
      return;
    }
    const details = await loadObjectDetailsForLocation(
      source.connectionId,
      source.bucket,
      key,
      false,
      source,
    );
    if (!details) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        setObjectPage(previewSelectionChangedObjectPage);
      }
      return;
    }
    await runPreviewRequest(details.key, source, {
      api,
      latestActiveTab,
      previewCancelRef,
      previewRequests,
      setPreview,
      setPreviewTarget,
      setPreviewRequest,
    });
  }

  return { previewObject };
}
