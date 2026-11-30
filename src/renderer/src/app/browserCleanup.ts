import { closeContextMenus } from "../state/contextMenuStore.js";
import { setInspector, setPreview } from "../state/objectDetailsStore.js";
import { setFocusedRowId, setNavigationRowId, setSelectionAnchorRowId } from "../state/objectListFocusStore.js";
import { setObjectDetailsRequest } from "../state/requestLifecycleStore.js";
import {
	invalidateDirectJumpRequest,
	invalidateLoadAllRequest,
	invalidateObjectDetailsRequest,
	invalidatePageListRequest,
} from "./request-guards/requestGuards.js";

export function clearInspectorDetails(): void {
	invalidateObjectDetailsRequest();
	setInspector(undefined);
	setObjectDetailsRequest(undefined);
}

export function clearTabDetailState(): void {
	clearInspectorDetails();
	setPreview(undefined);
	setSelectionAnchorRowId(undefined);
	setFocusedRowId(undefined);
	setNavigationRowId(undefined);
	closeContextMenus();
}

export function clearBrowserSelection(): void {
	invalidateDirectJumpRequest();
	invalidatePageListRequest();
	invalidateLoadAllRequest();
	clearTabDetailState();
}
