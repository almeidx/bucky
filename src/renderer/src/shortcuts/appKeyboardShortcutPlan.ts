import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { isPreviewableObjectRow } from "../app/state/appCollectionState.js";
import { isAppTransientSurfaceOpen, type AppTransientSurfaceState } from "./appTransientSurfaces.js";

export type CopySelectionKind = "key" | "uri";

export type AppKeyboardShortcutCommand =
	| { command: "clear-selected-rows" }
	| { command: "request-delete" }
	| { command: "open-single-object-rename" }
	| { command: "preview-object"; key: string }
	| { command: "focus-path-input" }
	| { command: "focus-filter-input" }
	| { command: "refresh-prefix"; tab: BrowseTabState }
	| { command: "close-active-tab" }
	| { command: "toggle-inspector" }
	| { command: "request-download" }
	| { command: "request-upload" }
	| { command: "copy-selection"; kind: CopySelectionKind }
	| { command: "select-all-loaded" };

export interface AppKeyboardShortcutCommandPlan {
	commands: readonly AppKeyboardShortcutCommand[];
	preventDefault: boolean;
}

export interface AppKeyboardShortcutCommandPlanEvent {
	altKey: boolean;
	ctrlKey: boolean;
	key: string;
	metaKey: boolean;
	shiftKey: boolean;
	target: EventTarget | null;
}

export interface AppKeyboardShortcutCommandPlanOptions extends AppTransientSurfaceState {
	activeTab?: BrowseTabState;
	event: AppKeyboardShortcutCommandPlanEvent;
	keyboardRowIndex?: number;
	objectContextHasKeyboardFocus: boolean;
	selectedRows: readonly ObjectRow[];
	tableHasKeyboardFocus: boolean;
	transientSurfaceElementOpen: boolean;
	visibleRows: readonly ObjectRow[];
}

/** Decides which commands a keydown runs and whether it swallows the browser default. */
export function resolveAppKeyboardShortcutCommands(
	options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
	if (options.transientSurfaceElementOpen || isAppTransientSurfaceOpen(options)) {
		return { commands: [], preventDefault: isPlainF5RefreshShortcut(options.event) };
	}

	const plans = [
		resolveObjectSelectionShortcutCommands(options),
		resolvePreviewShortcutCommands(options),
		resolveAcceleratorShortcutCommands(options),
	];
	const commands = plans.flatMap((plan) => plan.commands);

	return {
		commands,
		preventDefault: plans.some((plan) => plan.preventDefault),
	};
}

function resolveObjectSelectionShortcutCommands(
	options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
	const { activeTab, event, selectedRows } = options;
	const commands: AppKeyboardShortcutCommand[] = [];

	if (!isAppObjectSelectionShortcutAllowed(options)) {
		return { commands, preventDefault: false };
	}

	if (event.key === "Escape" && hasActiveObjectSelection(activeTab)) {
		commands.push({ command: "clear-selected-rows" });
	}
	if (event.key === "Delete" && selectedRows.length > 0 && isAppObjectActionShortcutAllowed(options)) {
		commands.push({ command: "request-delete" });
	}
	if (event.key === "F2" && selectedRows.length > 0 && isAppObjectActionShortcutAllowed(options)) {
		commands.push({ command: "open-single-object-rename" });
	}

	return { commands, preventDefault: commands.length > 0 };
}

function resolvePreviewShortcutCommands(
	options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
	const { activeTab, event, keyboardRowIndex, selectedRows, tableHasKeyboardFocus, visibleRows } = options;

	if (!isPreviewShortcutKey(event.key) || !isAppObjectSelectionShortcutAllowed(options)) {
		return { commands: [], preventDefault: false };
	}

	const previewShortcut = resolvePreviewShortcut({
		activeTab,
		keyboardRowIndex,
		selectedRows,
		tableHasKeyboardFocus,
		visibleRows,
	});
	return {
		commands: previewShortcut.row ? [{ command: "preview-object", key: previewShortcut.row.key }] : [],
		preventDefault: previewShortcut.preventDefault,
	};
}

function resolveAcceleratorShortcutCommands(
	options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
	const { activeTab, event } = options;
	const commands: AppKeyboardShortcutCommand[] = [];
	let preventDefault = false;

	function pushPreventedCommand(command: AppKeyboardShortcutCommand): void {
		preventDefault = true;
		commands.push(command);
	}

	if (isPlainF5RefreshShortcut(event)) {
		preventDefault = true;
		if (activeTab) {
			commands.push({ command: "refresh-prefix", tab: activeTab });
		}
		return { commands, preventDefault };
	}

	if (!event.ctrlKey && !event.metaKey) {
		return { commands, preventDefault };
	}

	const key = event.key.toLowerCase();
	if (key === "l") {
		pushPreventedCommand({ command: "focus-path-input" });
	}
	if (key === "f" && isAppObjectSelectionShortcutAllowed(options)) {
		pushPreventedCommand({ command: "focus-filter-input" });
	}
	if (key === "r") {
		preventDefault = true;
		if (activeTab) {
			commands.push({ command: "refresh-prefix", tab: activeTab });
		}
	}
	if (key === "w" && !isEditableTarget(event.target)) {
		pushPreventedCommand({ command: "close-active-tab" });
	}
	if (key === "i" && !isEditableTarget(event.target)) {
		pushPreventedCommand({ command: "toggle-inspector" });
	}
	if (key === "d" && isAppObjectActionShortcutAllowed(options)) {
		pushPreventedCommand({ command: "request-download" });
	}
	if (key === "u" && isAppObjectActionShortcutAllowed(options)) {
		pushPreventedCommand({ command: "request-upload" });
	}
	if (key === "c" && isAppObjectActionShortcutAllowed(options)) {
		pushPreventedCommand({ command: "copy-selection", kind: event.shiftKey ? "uri" : "key" });
	}
	if (key === "a" && isAppObjectActionShortcutAllowed(options)) {
		pushPreventedCommand({ command: "select-all-loaded" });
	}

	return { commands, preventDefault };
}

function isPlainF5RefreshShortcut(event: AppKeyboardShortcutCommandPlanEvent): boolean {
	return event.key === "F5" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

function isPreviewShortcutKey(key: string): boolean {
	return key === " " || key === "Spacebar";
}

function isAppObjectSelectionShortcutAllowed(options: AppKeyboardShortcutCommandPlanOptions): boolean {
	return !isEditableTarget(options.event.target) && !isAppTransientSurfaceOpen(options);
}

function isAppObjectActionShortcutAllowed(options: AppKeyboardShortcutCommandPlanOptions): boolean {
	return options.objectContextHasKeyboardFocus && isAppObjectSelectionShortcutAllowed(options);
}

export function isEditableTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}
	const tag = target.tagName.toLowerCase();
	return target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select";
}

export function hasActiveObjectSelection(activeTab?: BrowseTabState): boolean {
	return Boolean(activeTab && (activeTab.selectedKeys.length > 0 || (activeTab.selectedRowIds?.length ?? 0) > 0));
}

export function isTableKeyboardFocus(activeElement: Element | null, tableElement: HTMLElement | null): boolean {
	return Boolean(activeElement && tableElement?.contains(activeElement));
}

export function isObjectContextKeyboardFocus(activeElement: Element | null): boolean {
	return Boolean(activeElement?.closest("[data-object-shortcut-scope]"));
}

export interface PreviewShortcutResolutionOptions {
	activeTab?: BrowseTabState;
	keyboardRowIndex?: number;
	selectedRows: readonly ObjectRow[];
	tableHasKeyboardFocus: boolean;
	visibleRows: readonly ObjectRow[];
}

export interface PreviewShortcutResolution {
	preventDefault: boolean;
	row?: ObjectRow;
}

export function resolvePreviewShortcut({
	activeTab,
	keyboardRowIndex,
	selectedRows,
	tableHasKeyboardFocus,
	visibleRows,
}: PreviewShortcutResolutionOptions): PreviewShortcutResolution {
	const selected = selectedRows.length === 1 ? selectedRows[0] : undefined;
	const selectedRow = isPreviewableObjectRow(selected) ? selected : undefined;
	const row =
		selectedRow ??
		previewRowAtKeyboardFocus({
			activeTab,
			keyboardRowIndex,
			tableHasKeyboardFocus,
			visibleRows,
		});

	const resolution: PreviewShortcutResolution = {
		preventDefault: Boolean(row || hasActiveObjectSelection(activeTab) || tableHasKeyboardFocus),
	};
	if (row) {
		resolution.row = row;
	}
	return resolution;
}

function previewRowAtKeyboardFocus({
	activeTab,
	keyboardRowIndex,
	tableHasKeyboardFocus,
	visibleRows,
}: Pick<PreviewShortcutResolutionOptions, "activeTab" | "keyboardRowIndex" | "tableHasKeyboardFocus" | "visibleRows">):
	| ObjectRow
	| undefined {
	if (!tableHasKeyboardFocus || !activeTab) {
		return undefined;
	}
	const row = visibleRows[keyboardRowIndex ?? 0];
	return isPreviewableObjectRow(row) ? row : undefined;
}
