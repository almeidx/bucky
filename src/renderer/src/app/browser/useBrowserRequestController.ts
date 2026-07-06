import { useBrowserRequestControllerCleanup } from "./browserRequestControllerCleanup.js";
import { buildBrowserRequestControllerSections } from "./browserRequestControllerSections.js";
import { useBrowserRequestControllerState } from "./browserRequestControllerState.js";
import type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";
import { useRequestGuards } from "../request-guards/requestGuards.js";

export type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";

export function useBrowserRequestController(options: BrowserRequestControllerOptions) {
  const controllerState = useBrowserRequestControllerState();
  const guards = useRequestGuards({
    setLoadAllRequest: controllerState.setLoadAllRequest,
    setPageListRequest: controllerState.setPageListRequest,
  });
  const cleanup = useBrowserRequestControllerCleanup({
    controllerOptions: options,
    controllerState,
    guards,
  });

  return buildBrowserRequestControllerSections({ cleanup, controllerState, guards });
}

export type BrowserRequestController = ReturnType<typeof useBrowserRequestController>;
