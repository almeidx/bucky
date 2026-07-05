import type { AppControllerActionsOptions } from "./appControllerActionTypes.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";
import type { AppControllerCoreActions } from "./useAppControllerCoreActions.js";
import type { AppControllerDomainActions } from "./useAppControllerDomainActions.js";

export type AppControllerRootSurfaceActionsOptions = Pick<
  AppControllerActionsOptions,
  "api" | "browserRequests" | "refs"
>;

export function buildAppControllerSurfaceActionsOptions(
  { api, browserRequests, refs }: AppControllerRootSurfaceActionsOptions,
  {
    browserActions,
    chromeActions,
  }: Pick<AppControllerCoreActions, "browserActions" | "chromeActions">,
  {
    clipboardActions,
    connectionActions,
    objectActions,
    transferActions,
  }: Pick<
    AppControllerDomainActions,
    "clipboardActions" | "connectionActions" | "objectActions" | "transferActions"
  >,
): AppControllerSurfaceActionsOptions {
  return {
    api,
    browserActions,
    chromeActions,
    cleanupActions: browserRequests.cleanup,
    clipboardActions,
    connectionActions,
    objectActions,
    refs,
    transferActions,
  };
}
