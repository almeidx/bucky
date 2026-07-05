import { buildAppDialogProps } from "./appDialogProps.js";
import type { AppShellDialogProps, AppShellPropsOptions } from "./appShellPropTypes.js";

export function buildAppShellDialogProps({ actions }: AppShellPropsOptions): AppShellDialogProps {
  return buildAppDialogProps({
    setDialog: actions.setDialog,
    actions: actions.dialogs,
  });
}
