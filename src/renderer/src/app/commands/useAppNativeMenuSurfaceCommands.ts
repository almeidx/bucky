import { useNativeMenuCommands } from "../../commands/useNativeMenuCommands.js";
import { useCommandPaletteOpen } from "../../state/commandPaletteStore.js";
import { useBucketContextMenuOpen, useContextMenuOpen } from "../../state/contextMenuStore.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import { usePreviewRequest } from "../../state/requestLifecycleStore.js";
import {
  useRendererActiveConnection,
  useRendererDiagnosticsOpen,
  useRendererImportAvailable,
} from "../../state/rendererSnapshotStore.js";
import { isAppTransientSurfaceOpen } from "../../shortcuts/appKeyboardShortcutSurfaceGuards.js";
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
  const bucketContextMenuOpen = useBucketContextMenuOpen();
  const contextMenuOpen = useContextMenuOpen();
  const diagnosticsOpen = useRendererDiagnosticsOpen();
  const dialog = useDialogState();
  const importAvailable = useRendererImportAvailable();
  const paletteOpen = useCommandPaletteOpen();
  const previewOpen = useObjectPreviewOpen();
  const previewRequest = usePreviewRequest();
  const transientSurfaceOpen = isAppTransientSurfaceOpen({
    bucketContextMenuOpen,
    contextMenuOpen,
    diagnosticsOpen,
    dialogOpen: dialog.kind !== "none",
    paletteOpen,
    previewOverlayOpen: Boolean(previewOpen || previewRequest),
  });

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
    transientSurfaceOpen,
  });
}
