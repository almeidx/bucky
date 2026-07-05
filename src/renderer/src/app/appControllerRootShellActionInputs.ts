import type { AppControllerShellActionsInput } from "./appControllerShellActionTypes.js";
import type { AppControllerSurfaceActions } from "./appControllerSurfaceActionTypes.js";
import type { AppControllerCoreActions } from "./useAppControllerCoreActions.js";
import type { AppControllerDomainActions } from "./useAppControllerDomainActions.js";

export function buildAppControllerShellActionsInput(
  {
    browserActions,
    chromeActions,
  }: Pick<AppControllerCoreActions, "browserActions" | "chromeActions">,
  {
    bucketActions,
    clipboardActions,
    connectionActions,
    contextMenuActions,
    objectActions,
    transferActions,
  }: AppControllerDomainActions,
  { paletteActions, workspaceTopBarActions }: AppControllerSurfaceActions,
): AppControllerShellActionsInput {
  return {
    browserActions,
    bucketActions,
    chromeActions,
    clipboardActions,
    connectionActions,
    contextMenuActions,
    objectActions,
    paletteActions,
    transferActions,
    workspaceTopBarActions,
  };
}
