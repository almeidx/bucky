import { buildAppOverlayProps } from "./appOverlayProps.js";
import type {
  AppShellDialogProps,
  AppShellOverlayProps,
  AppShellPropsOptions,
} from "./appShellPropTypes.js";

export function buildAppShellOverlayProps({
  actions,
  dialogProps,
}: AppShellPropsOptions & {
  dialogProps: AppShellDialogProps;
}): AppShellOverlayProps {
  return buildAppOverlayProps({
    contextMenus: {
      ...actions.contextMenus,
    },
    diagnostics: {
      onSetOpen: actions.diagnostics.onSetOpen,
      onVerboseLoggingChange: actions.diagnostics.onVerboseLoggingChange,
    },
    dialogs: dialogProps,
    palette: {
      setQuery: actions.palette.setQuery,
      onClose: actions.palette.onClose,
      onAction: actions.palette.onAction,
    },
    preview: {
      onCancel: actions.preview.onCancel,
      onClose: actions.preview.onClose,
      requestDownload: actions.preview.requestDownload,
    },
  });
}
