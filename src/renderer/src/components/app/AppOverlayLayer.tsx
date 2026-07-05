import type { ComponentProps, ReactElement } from "react";
import { DialogRenderer } from "../dialogs/DialogRenderer.js";
import { AppContextMenuLayer } from "../menus/AppContextMenuLayer.js";
import { AppCommandPaletteOverlay } from "./AppCommandPaletteOverlay.js";
import { AppDiagnosticsOverlay } from "./AppDiagnosticsOverlay.js";
import { AppPreviewOverlay } from "./AppPreviewOverlay.js";

interface AppOverlayLayerProps {
  contextMenus: ComponentProps<typeof AppContextMenuLayer>;
  diagnostics: ComponentProps<typeof AppDiagnosticsOverlay>;
  dialogs: ComponentProps<typeof DialogRenderer>;
  palette: ComponentProps<typeof AppCommandPaletteOverlay>;
  preview: ComponentProps<typeof AppPreviewOverlay>;
}

export function AppOverlayLayer({
  contextMenus,
  diagnostics,
  dialogs,
  palette,
  preview,
}: AppOverlayLayerProps): ReactElement {
  return (
    <>
      <AppDiagnosticsOverlay {...diagnostics} />
      <AppCommandPaletteOverlay {...palette} />
      <AppContextMenuLayer {...contextMenus} />
      <AppPreviewOverlay {...preview} />
      <DialogRenderer {...dialogs} />
    </>
  );
}
