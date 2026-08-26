import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import {
  usePaletteCommandActions,
  type PaletteCommandActions,
} from "../../commands/usePaletteCommandActions.js";
import type { PaletteCommandTarget } from "../../commands/paletteCommandRunnerTypes.js";
import { getActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import {
  getRendererActiveConnection,
  getRendererActiveTab,
  isRendererImportAvailable,
} from "../../state/rendererSnapshotStore.js";
import type { AppCommandSurfaceActionsOptions } from "./appCommandSurfaceActionTypes.js";

type AppPaletteSurfaceActionsOptions = AppCommandSurfaceActionsOptions;

export function useAppPaletteSurfaceActions({
  commandActions,
  focusPathInput,
  navigationActions,
  objectActions,
  objectSelection,
}: AppPaletteSurfaceActionsOptions): PaletteCommandActions {
  return usePaletteCommandActions({
    latestPaletteTarget: paletteCommandTarget,
    calculateFolderSize: objectActions.calculateFolderSize,
    chooseBucket: navigationActions.chooseBucket,
    closeActiveTab: navigationActions.closeActiveTab,
    copySelection: objectActions.copySelection,
    focusPathInput,
    jumpPath: navigationActions.jumpPath,
    loadImportCandidates: commandActions.loadImportCandidates,
    openConnectionEditor: commandActions.openConnectionEditor,
    openCopySelectionDialog: (rows) =>
      objectActions.openRenameDialog(rows, dialogSourceFromTab(getRendererActiveTab()), "copy"),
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

function paletteCommandTarget(): PaletteCommandTarget {
  const { activeTab, selectedRows } = getActiveObjectSelection();
  return {
    activeConnection: getRendererActiveConnection(),
    activeTab,
    importAvailable: isRendererImportAvailable(),
    selectedRows,
  };
}
