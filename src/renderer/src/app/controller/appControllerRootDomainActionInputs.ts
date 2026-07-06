import type { AppControllerActionsOptions } from "./appControllerActionTypes.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type { AppControllerCoreActions } from "./useAppControllerCoreActions.js";

export type AppControllerRootDomainActionsOptions = Pick<
  AppControllerActionsOptions,
  "api" | "browserRequests" | "store"
>;

export function buildAppControllerDomainActionsOptions(
  { api, browserRequests, store }: AppControllerRootDomainActionsOptions,
  {
    browserActions,
    chromeActions,
  }: Pick<AppControllerCoreActions, "browserActions" | "chromeActions">,
): AppControllerDomainActionsOptions {
  return {
    api,
    browserActions,
    browserRequests,
    chromeActions,
    store,
  };
}
