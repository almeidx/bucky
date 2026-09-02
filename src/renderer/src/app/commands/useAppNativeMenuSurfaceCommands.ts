import { useEffect, useLayoutEffect, useRef } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  type NativeMenuCommandRunnerContext,
  runNativeMenuCommand,
} from "../../commands/nativeMenuCommandRunner.js";
import { useNativeMenuState } from "../../commands/useNativeMenuState.js";
import {
  hasOpenAppTransientSurfaceElement,
  isAppTransientSurfaceOpen,
} from "../../shortcuts/appKeyboardShortcutSurfaceGuards.js";
import { useCommandPaletteOpen } from "../../state/commandPaletteStore.js";
import { useBucketContextMenuOpen, useContextMenuOpen } from "../../state/contextMenuStore.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import { useObjectPageRows } from "../../state/objectPageStore.js";
import {
  useRendererActiveConnection,
  useRendererDiagnosticsOpen,
  useRendererImportAvailable,
  useRendererLayout,
  useRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import { useDownloadAttempt, usePreviewRequest } from "../../state/requestLifecycleStore.js";
import type { AppNativeMenuSurfaceCommandsOptions } from "./appCommandSurfaceActionTypes.js";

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
  const layout = useRendererLayout();
  const paletteOpen = useCommandPaletteOpen();
  const previewOpen = useObjectPreviewOpen();
  const previewRequest = usePreviewRequest();
  const downloadPending = Boolean(useDownloadAttempt());
  const rows = useObjectPageRows();
  const snapshot = useRendererSnapshot();
  const transientSurfaceOpen = isAppTransientSurfaceOpen({
    bucketContextMenuOpen,
    contextMenuOpen,
    diagnosticsOpen,
    dialogOpen: dialog.kind !== "none",
    paletteOpen,
    previewOverlayOpen: Boolean(previewOpen || previewRequest),
  });

  useNativeMenuState({
    activeConnection,
    activeTab,
    api,
    downloadPending,
    importAvailable,
    layout,
    loadedRowCount: rows.length,
    ready: Boolean(snapshot),
    selectedRowCount: selectedRows.length,
    transientSurfaceOpen,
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
    openSingleObjectRename: () =>
      objectActions.openRenameDialog(undefined, undefined, "move", "single-object"),
    refreshPrefix: navigationActions.refreshPrefix,
    requestDelete: objectActions.requestDelete,
    requestDownload: objectActions.requestDownload,
    requestUpload: objectActions.requestUpload,
    selectAllLoaded: objectSelection.selectAllLoaded,
    setDiagnosticsOpen: commandActions.setDiagnosticsOpen,
    toggleInspector: commandActions.toggleInspector,
    toggleTransferDrawer: commandActions.toggleTransferDrawer,
    transientSurfaceOpen,
  });
}

interface NativeMenuCommandOptions extends NativeMenuCommandRunnerContext {
  api: BuckyApi;
}

function useNativeMenuCommands(options: NativeMenuCommandOptions): void {
  const optionsRef = useRef(options);
  useLayoutEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    return options.api.onNativeMenuCommand((command) => {
      const current = optionsRef.current;
      void runNativeMenuCommand(
        {
          ...current,
          transientSurfaceOpen:
            current.transientSurfaceOpen ||
            hasOpenAppTransientSurfaceElement(typeof document === "undefined" ? null : document),
        },
        command,
      );
    });
  }, [options.api]);
}
