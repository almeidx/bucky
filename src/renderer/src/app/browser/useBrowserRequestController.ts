import * as guards from "../request-guards/requestGuards.js";
import { useBrowserRequestControllerCleanup } from "./browserRequestControllerCleanup.js";
import { buildBrowserRequestControllerSections } from "./browserRequestControllerSections.js";
import type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";

export type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";

export function useBrowserRequestController(options: BrowserRequestControllerOptions) {
	const cleanup = useBrowserRequestControllerCleanup({
		controllerOptions: options,
		guards,
	});

	return buildBrowserRequestControllerSections({ cleanup, guards });
}

export type BrowserRequestController = ReturnType<typeof useBrowserRequestController>;
