import type { HeadObjectDetails, PreviewResult } from "../../../shared/types.js";
import { type ContextMenusState, contextMenuStore, showBucketContextMenu } from "../state/contextMenuStore.js";
import { objectDetailsStore, setInspector, setPreview } from "../state/objectDetailsStore.js";
import {
	type ObjectListFocusState,
	getFocusedRowId,
	getNavigationRowId,
	getSelectionAnchorRowId,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "../state/objectListFocusStore.js";
import { connectionId, makeManifestDetails, tabId } from "../test/appTestFixtures.js";

interface TabDetailState {
	focus: ObjectListFocusState;
	inspector?: HeadObjectDetails;
	menus: ContextMenusState;
	preview?: PreviewResult;
}

export const CLEARED_TAB_DETAIL_STATE: TabDetailState = { focus: {}, menus: {} };

export function seedTabDetailState(): void {
	setInspector(makeManifestDetails());
	setPreview({ kind: "json", title: "manifest.json", bytesFetched: 2, text: "{}" });
	setFocusedRowId("object:manifest.json");
	setSelectionAnchorRowId("object:manifest.json");
	showBucketContextMenu({
		x: 24,
		y: 24,
		bucket: { name: "example-backups", status: "verified", manuallyPinned: false },
		source: { tabId, connectionId },
	});
}

export function readTabDetailState(): TabDetailState {
	return {
		focus: {
			focusedRowId: getFocusedRowId(),
			navigationRowId: getNavigationRowId(),
			selectionAnchorRowId: getSelectionAnchorRowId(),
		},
		inspector: objectDetailsStore.state.inspector,
		menus: contextMenuStore.state,
		preview: objectDetailsStore.state.preview,
	};
}
