import { type BrowseTabState } from "../../../../../shared/types.js";
import { type PreviewActions, usePreviewActions } from "../preview/usePreviewActions.js";
import {
  createObjectDetailDialogActions,
  type ObjectDetailDialogActionRunnerOptions,
  type ObjectDetailDialogActions,
} from "./objectDetailDialogActionRunner.js";
import {
  type ObjectDetailsActions,
  type ObjectDetailsActionsOptions,
} from "./objectDetailsActionTypes.js";
import { createObjectDetailsLoadActions } from "./objectDetailsLoadActions.js";
import { type LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
export type {
  ObjectDetailsActions,
  ObjectDetailsActionsOptions,
  ObjectDetailsApi,
  ObjectDetailsRequests,
} from "./objectDetailsActionTypes.js";
export type { ObjectDetailDialogActions } from "./objectDetailDialogActionRunner.js";

export function useObjectDetailsActions({
  activeTab,
  api,
  latestActiveTab,
  objectDetailsRequests,
  setDialog,
  setInspector,
  setObjectDetailsRequest,
  setObjectPage,
  setPreview,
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
    activeTab,
    latestActiveTab,
    loadObjectDetailsForLocation,
    setDialog,
    setObjectPage,
    setPreview,
  });
  const previewActions = usePreviewActions({
    activeTab,
    api,
    latestActiveTab,
    loadObjectDetailsForLocation,
    previewRequests: objectDetailsRequests,
    setObjectPage,
    setPreview,
    setPreviewRequest,
  });
  const inspectorActions = createObjectDetailsInspectorActions({
    activeTab,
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
  activeTab,
  latestActiveTab,
  loadObjectDetailsForLocation,
  setDialog,
  setObjectPage,
  setPreview,
}: ObjectDetailDialogActionsOptions): ObjectDetailDialogActions {
  return createObjectDetailDialogActions({
    activeTab,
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
  activeTab?: BrowseTabState;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
}

export function createObjectDetailsInspectorActions({
  activeTab,
  loadObjectDetailsForLocation,
}: ObjectDetailsInspectorActionsOptions): ObjectDetailsInspectorActions {
  async function loadInspector(key: string, includeTags = false): Promise<void> {
    const tab = activeTab;
    if (!tab?.connectionId || !tab.bucket) {
      return;
    }
    await loadObjectDetailsForLocation(tab.connectionId, tab.bucket, key, includeTags);
  }

  return { loadInspector };
}
