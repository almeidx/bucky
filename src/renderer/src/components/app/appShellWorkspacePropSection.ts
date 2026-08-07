import { buildAppWorkspaceProps } from "./appWorkspaceProps.js";
import type { AppShellPropsOptions, AppShellWorkspaceProps } from "./appShellPropTypes.js";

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
