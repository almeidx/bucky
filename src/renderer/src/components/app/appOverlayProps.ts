import type { ComponentProps } from "react";
import type { ObjectRenameActions } from "../browser/object-actions/rename/objectRenameActionTypes.js";
import type { AppOverlayLayer } from "./AppOverlayLayer.js";

type AppOverlayLayerProps = ComponentProps<typeof AppOverlayLayer>;
type ContextMenuProps = AppOverlayLayerProps["contextMenus"];
type PreviewProps = AppOverlayLayerProps["preview"];

interface AppContextMenuPropsOptions extends Omit<ContextMenuProps, "openCopyDialog"> {
  openRenameDialog: ObjectRenameActions["openRenameDialog"];
}

interface AppOverlayPropsOptions {
  contextMenus: AppContextMenuPropsOptions;
  diagnostics: AppOverlayLayerProps["diagnostics"];
  dialogs: AppOverlayLayerProps["dialogs"];
  palette: AppOverlayLayerProps["palette"];
  preview: PreviewProps;
}

export function buildAppOverlayProps({
  contextMenus,
  diagnostics,
  dialogs,
  palette,
  preview,
}: AppOverlayPropsOptions): AppOverlayLayerProps {
  const { openRenameDialog, ...contextMenuProps } = contextMenus;
  return {
    contextMenus: {
      ...contextMenuProps,
      openRenameDialog,
      openCopyDialog: (rows, source) => openRenameDialog(rows, source, "copy"),
    },
    diagnostics,
    dialogs,
    palette,
    preview,
  };
}
