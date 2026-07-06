import { buildObjectDetailsActions } from "./objectDetailsActionSections.js";
import type {
  ObjectDetailsActions,
  ObjectDetailsActionsOptions,
} from "./objectDetailsActionTypes.js";
import { createObjectDetailsInspectorActions } from "./objectDetailsInspectorActions.js";
import { createObjectDetailsLoadActions } from "./objectDetailsLoadActions.js";
import { useObjectDetailDialogActions } from "./useObjectDetailDialogActions.js";
import { usePreviewActions } from "../preview/usePreviewActions.js";

export type {
  ObjectDetailsActions,
  ObjectDetailsActionsOptions,
  ObjectDetailsApi,
  ObjectDetailsRequests,
} from "./objectDetailsActionTypes.js";

export function useObjectDetailsActions({
  activeTab,
  api,
  latestActiveTab,
  objectDetailsRequests,
  setDialog,
  setInspector,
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
