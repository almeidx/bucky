import { isCurrentObjectDetailsRequest } from "../../../app/request-guards/requestGuards.js";
import { setPreview } from "../../../state/objectDetailsStore.js";
import {
	beginObjectDetailsLoad,
	clearBrowserSelection,
	clearInspectorDetails,
	isPreviewOverlayOpen,
	shouldIgnoreHistoryMouseNavigation,
} from "./browserCleanup.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface BrowserCleanupActions {
	beginObjectDetailsLoad: () => number;
	clearBrowserSelection: () => void;
	clearInspectorDetails: () => void;
	clearPreview: () => void;
	isCurrentObjectDetailsLoad: (requestId: number) => boolean;
	isPreviewOverlayOpen: () => boolean;
	shouldIgnoreHistoryMouseNavigation: () => boolean;
}

const browserCleanupActions: BrowserCleanupActions = {
	beginObjectDetailsLoad,
	clearBrowserSelection,
	clearInspectorDetails,
	clearPreview: () => setPreview(undefined),
	isCurrentObjectDetailsLoad: isCurrentObjectDetailsRequest,
	isPreviewOverlayOpen,
	shouldIgnoreHistoryMouseNavigation,
};

// TRANSITIONAL(untangle): remove with app/controller
export function useBrowserCleanupActions(_options?: unknown): BrowserCleanupActions {
	return browserCleanupActions;
}
