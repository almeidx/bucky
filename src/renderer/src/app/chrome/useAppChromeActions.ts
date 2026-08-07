import { useLayoutActions } from "../../components/chrome/useLayoutActions.js";
import { useDiagnosticsActions } from "../../components/diagnostics/useDiagnosticsActions.js";
import { useRowSoftCeilingActions } from "../../components/dialogs/useRowSoftCeilingActions.js";
import { useDialogState } from "../../state/dialogStore.js";
import {
  useRendererConnections,
  useRendererLayout,
  useRendererRowSoftCeiling,
} from "../../state/rendererSnapshotStore.js";
import { useBucketListActions } from "../buckets/useBucketListActions.js";
import type { AppChromeActions, AppChromeActionsOptions } from "./appChromeActionTypes.js";
import { useRegionAdoptionPromptActions } from "../region-adoption/useRegionAdoptionActions.js";
import { captureInspectorFocusHandoff } from "../../components/chrome/inspectorFocusHandoff.js";

export type { AppChromeActions, AppChromeActionsOptions } from "./appChromeActionTypes.js";

export function useAppChromeActions({
  api,
  browserRequests,
  refs,
  setters,
  snapshotActions,
}: AppChromeActionsOptions): AppChromeActions {
  const dialog = useDialogState();
  const connections = useRendererConnections();
  const layout = useRendererLayout();
  const rowSoftCeiling = useRendererRowSoftCeiling();
  const layoutActions = useLayoutActions({
    api,
    layout,
    applyLayoutState: snapshotActions.applyLayoutState,
    captureInspectorFocusHandoff: () => captureInspectorFocusHandoff(refs.tableRef),
    setObjectPage: setters.setObjectPage,
  });
  const diagnosticsActions = useDiagnosticsActions({
    api,
    applyVerboseLoggingSnapshot: snapshotActions.applyVerboseLoggingSnapshot,
    setObjectPage: setters.setObjectPage,
  });
  const bucketActions = useBucketListActions({
    api,
    bucketListRequests: browserRequests.bucketList,
    latestActiveTab: snapshotActions.latestActiveTab,
    setBucketListNotice: setters.setBucketListNotice,
    setBuckets: setters.setBuckets,
  });
  const rowSoftCeilingActions = useRowSoftCeilingActions({
    api,
    dialog,
    rowSoftCeiling,
    applyRowSoftCeilingSnapshot: snapshotActions.applyRowSoftCeilingSnapshot,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  });
  const regionPromptActions = useRegionAdoptionPromptActions({
    connections,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  });

  return {
    bucketActions,
    diagnosticsActions,
    layoutActions,
    regionPromptActions,
    rowSoftCeilingActions,
  };
}
