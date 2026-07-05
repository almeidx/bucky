import type { ComponentProps } from "react";
import type { AppWorkspace } from "./AppWorkspace.js";

type WorkspaceProps = ComponentProps<typeof AppWorkspace>;

interface AppWorkspaceActions extends Omit<WorkspaceProps["actions"], "onToggleTransfers"> {
  toggleTransferDrawer(): void | Promise<void>;
}

interface AppWorkspacePropsOptions {
  actions: AppWorkspaceActions;
  refs: WorkspaceProps["refs"];
  warnings: WorkspaceProps["warnings"];
}

export function buildAppWorkspaceProps({
  actions,
  refs,
  warnings,
}: AppWorkspacePropsOptions): WorkspaceProps {
  const { toggleTransferDrawer, ...workspaceActions } = actions;
  return {
    actions: {
      ...workspaceActions,
      onToggleTransfers: () => void toggleTransferDrawer(),
    },
    refs,
    warnings,
  };
}
