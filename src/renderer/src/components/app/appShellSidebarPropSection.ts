import type { AppShellProps, AppShellPropsOptions } from "./appShellPropTypes.js";

export function buildAppShellSidebarProps({
  actions,
}: AppShellPropsOptions): AppShellProps["sidebar"] {
  return {
    ...actions.sidebar,
  };
}
