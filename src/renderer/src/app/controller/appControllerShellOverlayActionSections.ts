import { closeCommandPalette, setCommandPaletteQuery } from "../../state/commandPaletteStore.js";
import type {
  AppControllerShellActions,
  AppControllerShellActionsInput,
} from "./appControllerShellActionTypes.js";

export function buildShellDiagnosticsActions({
  chromeActions,
}: AppControllerShellActionsInput): AppControllerShellActions["diagnostics"] {
  return {
    onSetOpen: chromeActions.layoutActions.setDiagnosticsOpen,
    onVerboseLoggingChange: chromeActions.diagnosticsActions.setVerboseLogging,
  };
}

export function buildShellPaletteActions({
  paletteActions,
}: AppControllerShellActionsInput): AppControllerShellActions["palette"] {
  return {
    setQuery: setCommandPaletteQuery,
    onClose: closeCommandPalette,
    onAction: paletteActions.runPaletteAction,
  };
}

export function buildShellPreviewActions({
  browserActions,
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["preview"] {
  return {
    onCancel: browserActions.objectDetailsActions.cancelPreview,
    onClose: browserActions.objectDetailsActions.closePreviewOverlay,
    requestDownload: transferActions.requestDownload,
  };
}

export function buildShellUploadHandlers({
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["uploadHandlers"] {
  return {
    onDragLeave: transferActions.handleUploadDragLeave,
    onDragOver: transferActions.handleUploadDragOver,
    onDrop: transferActions.handleUploadDrop,
  };
}
