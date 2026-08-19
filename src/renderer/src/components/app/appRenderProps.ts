import { type ComponentProps } from "react";
import { type ObjectRenameActions } from "../browser/object-actions/rename/objectRenameActionTypes.js";
import { type AppOverlayLayer } from "./AppOverlayLayer.js";
import { type AppShell } from "./AppShell.js";
import { type AppWorkspace } from "./AppWorkspace.js";
import { buildAppDialogProps } from "./appDialogProps.js";
import {
  type AppShellDialogProps,
  type AppShellOverlayProps,
  type AppShellPropsOptions,
  type AppShellWorkspaceProps,
} from "./appShellPropTypes.js";
export type { AppShellActions } from "./appShellPropTypes.js";

type AppShellProps = ComponentProps<typeof AppShell>;

export function buildAppShellProps({ actions, refs }: AppShellPropsOptions): AppShellProps {
  const options = { actions, refs };
  const dialogProps = buildAppShellDialogProps(options);
  const overlayProps = buildAppShellOverlayProps({
    ...options,
    dialogProps,
  });
  const workspaceProps = buildAppShellWorkspaceProps(options);

  return {
    uploadHandlers: actions.uploadHandlers,
    sidebar: buildAppShellSidebarProps(options),
    workspace: workspaceProps,
    overlays: overlayProps,
  };
}

export function buildAppShellDialogProps({ actions }: AppShellPropsOptions): AppShellDialogProps {
  return buildAppDialogProps({
    setDialog: actions.setDialog,
    actions: actions.dialogs,
  });
}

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

export function buildAppShellSidebarProps({
  actions,
}: AppShellPropsOptions): AppShellProps["sidebar"] {
  return {
    ...actions.sidebar,
  };
}

export function buildAppShellWorkspaceProps({
  actions,
  refs,
}: AppShellPropsOptions): AppShellWorkspaceProps {
  return buildAppWorkspaceProps({
    actions: {
      browser: actions.workspace.browser,
      inspector: actions.workspace.inspector,
      topBar: actions.workspace.topBar,
      transferActivity: actions.workspace.transferActivity,
      toggleTransferDrawer: actions.workspace.toggleTransferDrawer,
    },
    firstRunActions: {
      onCreateConnection: actions.sidebar.onNewConnection,
      onImportConnections: actions.dialogs.loadImportCandidates,
    },
    refs,
    warnings: { onDismiss: actions.warnings.onDismiss },
  });
}

type WorkspaceProps = ComponentProps<typeof AppWorkspace>;

interface AppWorkspaceActions extends Omit<WorkspaceProps["actions"], "onToggleTransfers"> {
  toggleTransferDrawer(): void | Promise<void>;
}

interface AppWorkspacePropsOptions {
  actions: AppWorkspaceActions;
  firstRunActions: WorkspaceProps["firstRunActions"];
  refs: WorkspaceProps["refs"];
  warnings: WorkspaceProps["warnings"];
}

export function buildAppWorkspaceProps({
  actions,
  firstRunActions,
  refs,
  warnings,
}: AppWorkspacePropsOptions): WorkspaceProps {
  const { toggleTransferDrawer, ...workspaceActions } = actions;
  return {
    actions: {
      ...workspaceActions,
      onToggleTransfers: () => void toggleTransferDrawer(),
    },
    firstRunActions,
    refs,
    warnings,
  };
}
