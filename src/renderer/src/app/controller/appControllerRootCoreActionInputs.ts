import type { AppControllerActionsOptions } from "./appControllerActionTypes.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";

export type AppControllerRootCoreActionsOptions = Pick<
  AppControllerActionsOptions,
  "api" | "browserRequests" | "refs" | "store"
>;

export function buildAppControllerCoreActionsOptions({
  api,
  browserRequests,
  refs,
  store,
}: AppControllerRootCoreActionsOptions): AppControllerCoreActionsOptions {
  return {
    api,
    browserRequests,
    refs: { tableRef: refs.tableRef },
    store,
  };
}
