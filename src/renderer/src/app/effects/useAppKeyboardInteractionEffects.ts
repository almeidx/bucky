import { useBrowserViewModel } from "../../components/browser/shell/useBrowserViewModel.js";
import { useAppKeyboardShortcuts } from "../../hooks/shortcuts/useAppKeyboardShortcuts.js";
import { useCommandPaletteOpen } from "../../state/commandPaletteStore.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import { usePreviewRequest } from "../../state/requestLifecycleStore.js";
import {
  useRendererActiveTab,
  useRendererDiagnosticsOpen,
} from "../../state/rendererSnapshotStore.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";

type AppKeyboardInteractionEffectsOptions = Pick<
  AppInteractionEffectsOptions,
  "commandActions" | "navigationActions" | "objectActions" | "objectSelection" | "refs"
>;

export function useAppKeyboardInteractionEffects({
  commandActions,
  navigationActions,
  objectActions,
  objectSelection,
  refs,
}: AppKeyboardInteractionEffectsOptions): void {
  const activeTab = useRendererActiveTab();
  const diagnosticsOpen = useRendererDiagnosticsOpen();
  const dialog = useDialogState();
  const paletteOpen = useCommandPaletteOpen();
  const previewOpen = useObjectPreviewOpen();
  const previewRequest = usePreviewRequest();
  const { selectedRows, visibleRows } = useBrowserViewModel();

  useAppKeyboardShortcuts({
    activeTab,
    diagnosticsOpen,
    dialog,
    filterInputRef: refs.filterInputRef,
    paletteOpen,
    previewOpen,
    previewRequest,
    pathInputRef: refs.pathInputRef,
    selectedRows,
    tableRef: refs.tableRef,
    visibleRows,
    clearSelectedRows: objectSelection.clearSelectedRows,
    currentKeyboardRowIndex: objectSelection.currentKeyboardRowIndex,
    requestDelete: objectActions.requestDelete,
    openSingleObjectRename: () =>
      objectActions.openRenameDialog(undefined, undefined, "move", "single-object"),
    previewObject: objectActions.previewObject,
    openCommandPalette: commandActions.openCommandPalette,
    refreshPrefix: navigationActions.refreshPrefix,
    closeActiveTab: navigationActions.closeActiveTab,
    toggleInspector: commandActions.toggleInspector,
    requestDownload: objectActions.requestDownload,
    requestUpload: objectActions.requestUpload,
    copySelection: objectActions.copySelection,
    selectAllLoaded: objectSelection.selectAllLoaded,
  });
}
