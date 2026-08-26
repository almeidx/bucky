import type { BrowseTabState } from "../../../../../shared/types.js";
import { type PreviewActions, usePreviewActions } from "../preview/usePreviewActions.js";
import {
  createObjectDetailDialogActions,
  type ObjectDetailDialogActionRunnerOptions,
  type ObjectDetailDialogActions,
} from "./objectDetailDialogActionRunner.js";
import type {
  ObjectDetailsActions,
  ObjectDetailsActionsOptions,
} from "./objectDetailsActionTypes.js";
import { createObjectDetailsLoadActions } from "./objectDetailsLoadActions.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
export type {
  ObjectDetailsActions,
  ObjectDetailsActionsOptions,
  ObjectDetailsApi,
  ObjectDetailsRequests,
} from "./objectDetailsActionTypes.js";
export type { ObjectDetailDialogActions } from "./objectDetailDialogActionRunner.js";

export function useObjectDetailsActions({
  api,
  latestActiveTab,
  objectDetailsRequests,
  setDialog,
  setInspector,
  setObjectDetailsRequest,
  setObjectPage,
  setPreview,
  setPreviewTarget,
  setPreviewRequest,
  updateVisibleBucketStatus,
}: ObjectDetailsActionsOptions): ObjectDetailsActions {
  const { loadObjectDetailsForLocation } = createObjectDetailsLoadActions({
    api,
    latestActiveTab,
    objectDetailsRequests,
    setInspector,
    setObjectDetailsRequest,
    setObjectPage,
    updateVisibleBucketStatus,
  });
  const dialogActions = useObjectDetailDialogActions({
    latestActiveTab,
    loadObjectDetailsForLocation,
    setDialog,
    setObjectPage,
    setPreview,
  });
  const previewActions = usePreviewActions({
    api,
    latestActiveTab,
    loadObjectDetailsForLocation,
    previewRequests: objectDetailsRequests,
    setObjectPage,
    setPreview,
    setPreviewTarget,
    setPreviewRequest,
  });
  const inspectorActions = createObjectDetailsInspectorActions({
    latestActiveTab,
    loadObjectDetailsForLocation,
  });

  return buildObjectDetailsActions({
    dialogActions,
    inspectorActions,
    loadObjectDetailsForLocation,
    previewActions,
  });
}

interface ObjectDetailsActionSectionsOptions {
  dialogActions: ObjectDetailDialogActions;
  inspectorActions: ObjectDetailsInspectorActions;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
  previewActions: PreviewActions;
}

export function buildObjectDetailsActions({
  dialogActions,
  inspectorActions,
  loadObjectDetailsForLocation,
  previewActions,
}: ObjectDetailsActionSectionsOptions): ObjectDetailsActions {
  return {
    cancelPreview: previewActions.cancelPreview,
    clearDeletedPreviewState: previewActions.clearDeletedPreviewState,
    closePreviewOverlay: previewActions.closePreviewOverlay,
    loadInspector: inspectorActions.loadInspector,
    loadObjectDetailsForLocation,
    openMetadataDialog: dialogActions.openMetadataDialog,
    openPresignDialog: dialogActions.openPresignDialog,
    openTagsDialog: dialogActions.openTagsDialog,
    previewObject: previewActions.previewObject,
    renamePreviewKey: previewActions.renamePreviewKey,
  };
}

type ObjectDetailDialogActionsOptions = ObjectDetailDialogActionRunnerOptions;

export function useObjectDetailDialogActions({
  latestActiveTab,
  loadObjectDetailsForLocation,
  setDialog,
  setObjectPage,
  setPreview,
}: ObjectDetailDialogActionsOptions): ObjectDetailDialogActions {
  return createObjectDetailDialogActions({
    latestActiveTab,
    loadObjectDetailsForLocation,
    setDialog,
    setObjectPage,
    setPreview,
  });
}

export interface ObjectDetailsInspectorActions {
  loadInspector(key: string, includeTags?: boolean): Promise<void>;
}

interface ObjectDetailsInspectorActionsOptions {
  latestActiveTab(): BrowseTabState | undefined;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
}

export function createObjectDetailsInspectorActions({
  latestActiveTab,
  loadObjectDetailsForLocation,
}: ObjectDetailsInspectorActionsOptions): ObjectDetailsInspectorActions {
  async function loadInspector(key: string, includeTags = false): Promise<void> {
    const tab = latestActiveTab();
    if (!tab?.connectionId || !tab.bucket) {
      return;
    }
    await loadObjectDetailsForLocation(tab.connectionId, tab.bucket, key, includeTags);
  }

  return { loadInspector };
}
