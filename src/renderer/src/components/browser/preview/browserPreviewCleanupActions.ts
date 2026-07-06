import type { PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";

export interface BrowserPreviewCleanupActionsOptions {
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
}

export interface BrowserPreviewCleanupActions {
  clearPreview(): void;
}

export function createBrowserPreviewCleanupActions({
  setPreview,
}: BrowserPreviewCleanupActionsOptions): BrowserPreviewCleanupActions {
  function clearPreview(): void {
    setPreview(undefined);
  }

  return { clearPreview };
}
