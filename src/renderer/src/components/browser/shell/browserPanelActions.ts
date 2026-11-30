import type { ObjectRow } from "../../../../../shared/types.js";
import { refreshPrefix } from "../../../app/prefixes/prefixListing.js";
import { showWorkspaceContextMenu } from "../../../state/contextMenuStore.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { openFolderInNewTab } from "../navigation/browserNavigation.js";

export function refreshActivePrefix(): void {
	const activeTab = getRendererActiveTab();
	if (activeTab) {
		void refreshPrefix(activeTab);
	}
}

/** A middle click on a folder row opens the folder in a new tab. */
export function openFolderRowFromAuxClick(
	row: ObjectRow,
	event: { button: number; preventDefault: () => void; stopPropagation: () => void },
): void {
	if (row.type !== "prefix" || event.button !== 1) {
		return;
	}
	event.preventDefault();
	event.stopPropagation();
	void openFolderInNewTab(row);
}

/** Opens the workspace menu for a right click on empty list space. */
export function openWorkspaceContextMenu(event: {
	clientX: number;
	clientY: number;
	currentTarget: HTMLElement;
	target: EventTarget | null;
	preventDefault: () => void;
}): void {
	if (!isBlankWorkspaceContextMenuTarget(event.target, event.currentTarget)) {
		return;
	}
	const source = dialogSourceFromTab(getRendererActiveTab());
	if (!source) {
		return;
	}
	event.preventDefault();
	// A keyboard-invoked context menu reports no pointer position.
	const keyboardInvoked = event.clientX === 0 && event.clientY === 0;
	showWorkspaceContextMenu({
		x: keyboardInvoked ? 24 : event.clientX,
		y: keyboardInvoked ? 24 : event.clientY,
		source,
	});
}

export function isBlankWorkspaceContextMenuTarget(target: EventTarget | null, workspace?: HTMLElement): boolean {
	if (!(target instanceof Element)) {
		return false;
	}
	if (workspace && !workspace.contains(target)) {
		return false;
	}
	return !target.closest('[data-object-row], thead, button, a, input, select, textarea, [role="button"]');
}
