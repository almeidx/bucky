import { useEffect } from "react";
import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { objectTableRef } from "../app/focusTargets.js";
import { refreshPrefix } from "../app/prefixes/prefixListing.js";
import { copySelection } from "../commands/clipboard.js";
import { focusFilterInput, focusPathInput } from "../commands/inputFocus.js";
import { requestDelete } from "../components/browser/object-actions/delete/objectDelete.js";
import { previewObject } from "../components/browser/preview/objectPreview.js";
import {
	clearSelectedRows,
	currentKeyboardRowIndex,
	selectAllLoaded,
} from "../components/browser/selection/objectSelection.js";
import { useBrowserViewModel } from "../components/browser/shell/useBrowserViewModel.js";
import { closeActiveTab } from "../components/chrome/tabLifecycle.js";
import { toggleInspector } from "../components/chrome/workspaceLayout.js";
import { openRenameDialog } from "../components/dialogs/objectRename.js";
import { requestDownload } from "../components/transfers/downloadActions.js";
import { requestUpload } from "../components/transfers/uploadActions.js";
import { useControlOrMetaHotkeys } from "../hooks/shortcuts/useControlOrMetaHotkeys.js";
import { openCommandPalette } from "../state/commandPaletteStore.js";
import { useRendererActiveTab } from "../state/rendererSnapshotStore.js";
import {
	type AppKeyboardShortcutCommand,
	isObjectContextKeyboardFocus,
	isTableKeyboardFocus,
	resolveAppKeyboardShortcutCommands,
} from "./appKeyboardShortcutPlan.js";
import {
	type AppTransientSurfaceState,
	hasOpenAppTransientSurfaceElement,
	isAppTransientSurfaceOpen,
	useAppTransientSurfaceState,
} from "./appTransientSurfaces.js";

/** What the window keydown listener knows about the workspace: the state of the render that registered it. */
export interface AppKeyboardShortcutState extends AppTransientSurfaceState {
	activeTab?: BrowseTabState;
	selectedRows: readonly ObjectRow[];
	visibleRows: readonly ObjectRow[];
}

/** Registers the app's keyboard shortcuts: Ctrl/Cmd+K for the palette and the window-level object and tab shortcuts. */
export function useAppKeyboardShortcuts(): void {
	const activeTab = useRendererActiveTab();
	const surfaces = useAppTransientSurfaceState();
	const { selectedRows, visibleRows } = useBrowserViewModel();
	const transientSurfaceOpen = isAppTransientSurfaceOpen(surfaces);

	useControlOrMetaHotkeys(
		"K",
		() => {
			if (
				!transientSurfaceOpen &&
				!hasOpenAppTransientSurfaceElement(typeof document === "undefined" ? null : document)
			) {
				openCommandPalette();
			}
		},
		{
			enabled: !transientSurfaceOpen,
			stopPropagation: false,
			target: typeof document === "undefined" ? null : document,
		},
	);

	// No dependency list by design: the listener is replaced after every render
	// and judges a key press by that render's state.
	useEffect(() => {
		const listener = createAppKeyboardShortcutListener({ ...surfaces, activeTab, selectedRows, visibleRows });
		window.addEventListener("keydown", listener);
		return () => window.removeEventListener("keydown", listener);
	});
}

export function createAppKeyboardShortcutListener(
	state: AppKeyboardShortcutState,
): (event: globalThis.KeyboardEvent) => void {
	return (event) => {
		const tableHasKeyboardFocus = isTableKeyboardFocus(document.activeElement, objectTableRef.current);
		const plan = resolveAppKeyboardShortcutCommands({
			...state,
			event,
			keyboardRowIndex: state.activeTab && tableHasKeyboardFocus ? currentKeyboardRowIndex(state.activeTab) : undefined,
			objectContextHasKeyboardFocus: isObjectContextKeyboardFocus(document.activeElement),
			previewOverlayOpen: state.previewOverlayOpen || Boolean(document.querySelector("[data-preview-overlay]")),
			tableHasKeyboardFocus,
			transientSurfaceElementOpen: hasOpenAppTransientSurfaceElement(document),
		});

		if (plan.preventDefault) {
			event.preventDefault();
		}
		for (const command of plan.commands) {
			runAppKeyboardShortcutCommand(command);
		}
	};
}

export function runAppKeyboardShortcutCommand(command: AppKeyboardShortcutCommand): void {
	switch (command.command) {
		case "clear-selected-rows":
			void clearSelectedRows();
			break;
		case "request-delete":
			void requestDelete();
			break;
		case "open-single-object-rename":
			openRenameDialog(undefined, undefined, "move", "single-object");
			break;
		case "preview-object":
			void previewObject(command.key);
			break;
		case "focus-path-input":
			focusPathInput();
			break;
		case "focus-filter-input":
			focusFilterInput();
			break;
		case "refresh-prefix":
			void refreshPrefix(command.tab);
			break;
		case "close-active-tab":
			void closeActiveTab();
			break;
		case "toggle-inspector":
			void toggleInspector();
			break;
		case "request-download":
			void requestDownload();
			break;
		case "request-upload":
			void requestUpload();
			break;
		case "copy-selection":
			void copySelection(command.kind);
			break;
		case "select-all-loaded":
			void selectAllLoaded();
			break;
	}
}
