import type { ComponentProps } from "react";
import type { AppShell } from "./AppShell.js";
import type { AppShellPropsOptions } from "./appShellPropTypes.js";
import { buildAppShellDialogProps } from "./appShellDialogPropSection.js";
import { buildAppShellOverlayProps } from "./appShellOverlayPropSection.js";
import { buildAppShellSidebarProps } from "./appShellSidebarPropSection.js";
import { buildAppShellWorkspaceProps } from "./appShellWorkspacePropSection.js";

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
