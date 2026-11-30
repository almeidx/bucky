import {
	type BucketContextMenuState,
	closeBucketContextMenu,
	closeContextMenu,
	type ContextMenuState,
} from "../../state/contextMenuStore.js";
import { isActiveConnectionDialogSource, isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";

export const STALE_CONTEXT_MENU_STATUS = "Context menu selection changed. Open the menu again to act on items.";
export const STALE_BUCKET_CONTEXT_MENU_STATUS = "Bucket context changed. Open the bucket menu again to continue.";

// The menu is passed in rather than read from the store: a menu item dismisses
// its menu before running its action, so by the time these run the store has
// already been cleared. The component that rendered the menu supplies the one it
// was showing.

/** Closes the selection menu and runs `action`, unless the tab has moved away from where the menu was opened. */
export function runContextMenuAction(
	menu: ContextMenuState | undefined,
	action: (menu: ContextMenuState) => void,
): void {
	if (!menu) {
		return;
	}
	closeContextMenu();
	if (!isActiveDialogSource(getRendererActiveTab(), menu.source)) {
		setObjectPage((current) => ({
			...current,
			status: STALE_CONTEXT_MENU_STATUS,
		}));
		return;
	}
	action(menu);
}

/** Closes the bucket menu and runs `action`, unless the tab has moved to another connection since the menu was opened. */
export function runBucketContextMenuAction(
	menu: BucketContextMenuState | undefined,
	action: (menu: BucketContextMenuState) => void,
): void {
	if (!menu) {
		return;
	}
	closeBucketContextMenu();
	if (!isActiveConnectionDialogSource(getRendererActiveTab(), menu.source)) {
		setObjectPage((current) => ({
			...current,
			status: STALE_BUCKET_CONTEXT_MENU_STATUS,
		}));
		return;
	}
	action(menu);
}

// TRANSITIONAL(untangle): remove with app/controller
export interface ContextMenuActions {
	runBucketContextMenuAction: typeof runBucketContextMenuAction;
	runContextMenuAction: typeof runContextMenuAction;
}

const contextMenuActions: ContextMenuActions = { runBucketContextMenuAction, runContextMenuAction };

// TRANSITIONAL(untangle): remove with app/controller
export function createContextMenuActions(_options?: unknown): ContextMenuActions {
	return contextMenuActions;
}
