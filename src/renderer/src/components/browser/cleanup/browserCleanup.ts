import {
	beginObjectDetailsRequest,
	invalidateDirectJumpRequest,
	invalidateLoadAllRequest,
	invalidateObjectDetailsRequest,
	invalidatePageListRequest,
} from "../../../app/request-guards/requestGuards.js";
import { isCommandPaletteOpen } from "../../../state/commandPaletteStore.js";
import { closeContextMenus, isBucketContextMenuOpen, isContextMenuOpen } from "../../../state/contextMenuStore.js";
import { isDialogOpen } from "../../../state/dialogStore.js";
import { isObjectPreviewOpen, setInspector, setPreview } from "../../../state/objectDetailsStore.js";
import { setFocusedRowId, setNavigationRowId, setSelectedIndexAnchor } from "../../../state/objectListFocusStore.js";
import { isPreviewRequestOpen, setObjectDetailsRequest } from "../../../state/requestLifecycleStore.js";

/** Starts an object-details load: older loads go stale and the inspector empties until this one lands. */
export function beginObjectDetailsLoad(): number {
	const requestId = beginObjectDetailsRequest();
	setInspector(undefined);
	setObjectDetailsRequest(undefined);
	return requestId;
}

export function clearInspectorDetails(): void {
	invalidateObjectDetailsRequest();
	setInspector(undefined);
	setObjectDetailsRequest(undefined);
}

/** Drops what belonged to the listing the tab showed before: object details, preview, row focus and open menus. */
export function clearTabDetailState(): void {
	clearInspectorDetails();
	setPreview(undefined);
	setSelectedIndexAnchor(undefined);
	setFocusedRowId(undefined);
	setNavigationRowId(undefined);
	closeContextMenus();
}

/** Drops everything that belongs to the listing being left: its in-flight requests as well as its detail state. */
export function clearBrowserSelection(): void {
	invalidateDirectJumpRequest();
	invalidatePageListRequest();
	invalidateLoadAllRequest();
	clearTabDetailState();
}

// The rendered overlay can outlive the store flags (a cleared preview stays on
// screen until React removes the dialog), so it is checked as well.
export function isPreviewOverlayOpen(): boolean {
	return isObjectPreviewOpen() || isPreviewRequestOpen() || Boolean(document.querySelector("[data-preview-overlay]"));
}

export function shouldIgnoreHistoryMouseNavigation(): boolean {
	return (
		isDialogOpen() ||
		isCommandPaletteOpen() ||
		isContextMenuOpen() ||
		isBucketContextMenuOpen() ||
		isPreviewOverlayOpen()
	);
}
