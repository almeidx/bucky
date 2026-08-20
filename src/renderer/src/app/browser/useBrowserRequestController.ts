import { setLoadAllRequest, setPageListRequest } from "../../state/requestLifecycleStore.js";
import { useBrowserRequestControllerCleanup } from "./browserRequestControllerCleanup.js";
import { buildBrowserRequestControllerSections } from "./browserRequestControllerSections.js";
import type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";
import { useRequestGuards } from "../request-guards/requestGuards.js";

export type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";

export function useBrowserRequestController(options: BrowserRequestControllerOptions) {
  const guards = useRequestGuards({ setLoadAllRequest, setPageListRequest });
  const cleanup = useBrowserRequestControllerCleanup({
    controllerOptions: options,
    guards,
  });

  return buildBrowserRequestControllerSections({ cleanup, guards });
}

export type BrowserRequestController = ReturnType<typeof useBrowserRequestController>;
