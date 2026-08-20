import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import {
  usePaletteCommandActions,
  type PaletteCommandActions,
} from "../../commands/usePaletteCommandActions.js";
import {
  useRendererActiveConnection,
  useRendererImportAvailable,
} from "../../state/rendererSnapshotStore.js";
import type { AppCommandSurfaceActionsOptions } from "./appCommandSurfaceActionTypes.js";

type AppPaletteSurfaceActionsOptions = Omit<AppCommandSurfaceActionsOptions, "api">;

export function useAppPaletteSurfaceActions({
  activeTab,
  commandActions,
  focusPathInput,
  navigationActions,
  objectActions,
  objectSelection,
  selectedRows,
}: AppPaletteSurfaceActionsOptions): PaletteCommandActions {
  const activeConnection = useRendererActiveConnection();
  const importAvailable = useRendererImportAvailable();

  return usePaletteCommandActions({
    activeConnection,
    activeTab,
    importAvailable,
    selectedRows,
    chooseBucket: navigationActions.chooseBucket,
    closeActiveTab: navigationActions.closeActiveTab,
    copySelection: objectActions.copySelection,
    focusPathInput,
    jumpPath: navigationActions.jumpPath,
    loadImportCandidates: commandActions.loadImportCandidates,
    openConnectionEditor: commandActions.openConnectionEditor,
    openCopySelectionDialog: (rows) =>
      objectActions.openRenameDialog(rows, dialogSourceFromTab(activeTab), "copy"),
    openManualBucketDialog: commandActions.openManualBucketDialog,
    openMetadataDialog: objectActions.openMetadataDialog,
    openNewConnectionDialog: commandActions.openNewConnectionDialog,
    openNewTab: navigationActions.openNewTab,
    openPresignDialog: objectActions.openPresignDialog,
    openRenameDialog: objectActions.openRenameDialog,
    openTagsDialog: objectActions.openTagsDialog,
    previewObject: objectActions.previewObject,
    refreshBuckets: commandActions.refreshBuckets,
    refreshPrefix: navigationActions.refreshPrefix,
    requestDelete: objectActions.requestDelete,
    requestDownload: objectActions.requestDownload,
    requestUpload: objectActions.requestUpload,
    selectAllLoaded: objectSelection.selectAllLoaded,
    selectConnection: navigationActions.selectConnection,
    setDiagnosticsOpen: commandActions.setDiagnosticsOpen,
    testConnectionFromEditor: commandActions.testConnectionFromEditor,
    toggleInspector: commandActions.toggleInspector,
    toggleTransferDrawer: commandActions.toggleTransferDrawer,
  });
}
