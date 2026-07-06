import { useNativeMenuCommands } from "../../commands/useNativeMenuCommands.js";
import {
  useRendererActiveConnection,
  useRendererDiagnosticsOpen,
  useRendererImportAvailable,
} from "../../state/rendererSnapshotStore.js";
import type { AppCommandSurfaceActionsOptions } from "./appCommandSurfaceActionTypes.js";

type AppNativeMenuSurfaceCommandsOptions = AppCommandSurfaceActionsOptions;

export function useAppNativeMenuSurfaceCommands({
  api,
  activeTab,
  commandActions,
  focusPathInput,
  navigationActions,
  objectActions,
  objectSelection,
  selectedRows,
}: AppNativeMenuSurfaceCommandsOptions): void {
  const activeConnection = useRendererActiveConnection();
  const diagnosticsOpen = useRendererDiagnosticsOpen();
  const importAvailable = useRendererImportAvailable();

  useNativeMenuCommands({
    activeConnection,
    activeTab,
    api,
    diagnosticsOpen,
    importAvailable,
    selectedRows,
    closeActiveTab: navigationActions.closeActiveTab,
    copySelection: objectActions.copySelection,
    focusPathInput,
    loadImportCandidates: commandActions.loadImportCandidates,
    navigateHistory: navigationActions.navigateHistory,
    navigateUp: navigationActions.navigateUp,
    openCommandPalette: commandActions.openCommandPalette,
    openConnectionEditor: commandActions.openConnectionEditor,
    openNewConnectionDialog: commandActions.openNewConnectionDialog,
    openNewTab: navigationActions.openNewTab,
    refreshPrefix: navigationActions.refreshPrefix,
    requestDownload: objectActions.requestDownload,
    requestUpload: objectActions.requestUpload,
    selectAllLoaded: objectSelection.selectAllLoaded,
    setDiagnosticsOpen: commandActions.setDiagnosticsOpen,
    toggleInspector: commandActions.toggleInspector,
    toggleTransferDrawer: commandActions.toggleTransferDrawer,
  });
}
