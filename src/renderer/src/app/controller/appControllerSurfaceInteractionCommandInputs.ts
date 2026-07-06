import { openCommandPalette } from "../../state/commandPaletteStore.js";
import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";

export function buildSurfaceCommandActions({
  chromeActions,
  connectionActions,
}: AppControllerSurfaceActionsOptions): AppInteractionEffectsOptions["commandActions"] {
  const {
    layoutActions: { setDiagnosticsOpen, toggleInspector, toggleTransferDrawer },
  } = chromeActions;
  const {
    commandActions: connectionCommandActions,
    editorActions: { openConnectionEditor, testConnectionFromEditor },
    importActions: { loadImportCandidates },
    manualBucketActions: { openManualBucketDialog },
  } = connectionActions;

  return {
    loadImportCandidates,
    openCommandPalette,
    openConnectionEditor,
    openManualBucketDialog,
    openNewConnectionDialog: connectionCommandActions.openNewConnectionDialog,
    refreshBuckets: connectionCommandActions.refreshBuckets,
    setDiagnosticsOpen,
    testConnectionFromEditor,
    toggleInspector,
    toggleTransferDrawer,
  };
}
