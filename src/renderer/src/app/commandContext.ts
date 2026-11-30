import { useSelector } from "@tanstack/react-store";
import { type CommandFacts, type CommandId, COMMANDS } from "../../../shared/commands.js";
import type { AppState, BrowseTabState, ConnectionMetadata, ObjectRow } from "../../../shared/types.js";
import { historyDestination } from "../state/browseTabNavigationHelpers.js";
import { type DialogSource, dialogSourceFromTab, isSameDialogSource } from "../state/dialogSources.js";
import { getObjectPageRows, useObjectPageRows } from "../state/objectPageStore.js";
import { getActiveObjectSelection, useActiveObjectSelection } from "../state/objectSelectionStoreSelectors.js";
import {
	getRendererActiveConnection,
	getRendererLayout,
	isRendererImportAvailable,
	useRendererActiveConnection,
	useRendererImportAvailable,
	useRendererLayout,
} from "../state/rendererSnapshotStore.js";
import {
	type FolderSizePrefixRequestState,
	getDownloadAttempt,
	getFolderSizePrefixRequests,
	requestLifecycleStore,
	useDownloadAttempt,
} from "../state/requestLifecycleStore.js";
import type { ThemeMode } from "../state/themeModeStore.js";

/**
 * The workspace a command is judged against and runs in. Surfaces that act on
 * the active selection take it from the stores; a context menu substitutes the
 * rows and source it was opened on.
 */
export interface CommandContext {
	tab?: BrowseTabState;
	connection?: ConnectionMetadata;
	/** Absent until the snapshot has loaded. */
	layout?: AppState["layout"];
	importAvailable: boolean;
	loadedRowCount: number;
	/** The rows object commands act on. */
	rows: ObjectRow[];
	/** Where those rows live; absent without an open bucket. */
	source?: DialogSource;
	downloadPending: boolean;
	folderSizePrefixRequests: readonly FolderSizePrefixRequestState[];
}

export function currentCommandContext(): CommandContext {
	const { activeTab, selectedRows } = getActiveObjectSelection();
	return {
		tab: activeTab,
		connection: getRendererActiveConnection(),
		layout: getRendererLayout(),
		importAvailable: isRendererImportAvailable(),
		loadedRowCount: getObjectPageRows().length,
		rows: selectedRows,
		source: dialogSourceFromTab(activeTab),
		downloadPending: Boolean(getDownloadAttempt()),
		folderSizePrefixRequests: getFolderSizePrefixRequests(),
	};
}

export function useCommandContext(): CommandContext {
	const { activeTab, selectedRows } = useActiveObjectSelection();
	return {
		tab: activeTab,
		connection: useRendererActiveConnection(),
		layout: useRendererLayout(),
		importAvailable: useRendererImportAvailable(),
		loadedRowCount: useObjectPageRows().length,
		rows: selectedRows,
		source: dialogSourceFromTab(activeTab),
		downloadPending: Boolean(useDownloadAttempt()),
		folderSizePrefixRequests: useSelector(requestLifecycleStore, (state) => state.folderSizePrefixRequests) ?? [],
	};
}

/** What the surface asking knows about the keyboard; a surface that takes the keyboard itself has neither. */
interface CommandKeyboardState {
	objectContextFocused: boolean;
	transientSurfaceOpen: boolean;
}

const NO_KEYBOARD_STATE: CommandKeyboardState = { objectContextFocused: false, transientSurfaceOpen: false };

export function commandFacts(context: CommandContext, keyboard = NO_KEYBOARD_STATE): CommandFacts {
	const { layout, rows, source, tab } = context;
	const prefixRows = rows.filter((row) => row.type === "prefix");
	return {
		ready: Boolean(layout),
		transientSurfaceOpen: keyboard.transientSurfaceOpen,
		activeTab: Boolean(tab),
		tabConnection: Boolean(tab?.connectionId),
		activeConnection: Boolean(context.connection),
		bucketOpen: Boolean(source),
		importAvailable: context.importAvailable,
		loadedRowCount: context.loadedRowCount,
		selectedRowCount: rows.length,
		selectedPrefixCount: prefixRows.length,
		selectionStored: hasActiveObjectSelection(tab),
		objectContextFocused: keyboard.objectContextFocused,
		canGoBack: Boolean(tab?.historyBack?.length),
		canGoForward: Boolean(tab?.historyForward?.length),
		backDestination: Boolean(historyDestination(tab, "back")),
		forwardDestination: Boolean(historyDestination(tab, "forward")),
		canGoUp: Boolean(tab?.bucket && tab.prefix),
		inspectorOpen: Boolean(layout?.inspectorOpen),
		transferDrawerOpen: Boolean(layout?.transferDrawerOpen),
		diagnosticsOpen: Boolean(layout?.diagnosticsOpen),
		downloadPending: context.downloadPending,
		folderSizePending:
			source !== undefined &&
			prefixRows.some((row) =>
				context.folderSizePrefixRequests.some(
					(request) =>
						request.rowId === row.id && request.key === row.key && isSameDialogSource(request.source, source),
				),
			),
	};
}

export function hasActiveObjectSelection(tab?: BrowseTabState): boolean {
	return Boolean(tab && (tab.selectedKeys.length > 0 || (tab.selectedRowIds?.length ?? 0) > 0));
}

export function isObjectContextKeyboardFocus(activeElement: Element | null): boolean {
	return Boolean(activeElement?.closest("[data-object-shortcut-scope]"));
}

export function isEditableTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}
	const tag = target.tagName.toLowerCase();
	return target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select";
}

function chordOn(
	id: CommandId,
	platform: string,
	primaryModifiers: { apple: string; other: string },
): string[] | undefined {
	const primaryModifier = /Mac|iPhone|iPad/u.test(platform) ? primaryModifiers.apple : primaryModifiers.other;
	return COMMANDS[id].key?.chord.split("+").map((part) => (part === "CmdOrCtrl" ? primaryModifier : part));
}

/** The key that runs `id`, as shown to the user on `platform`. */
export function commandKeyHint(id: CommandId, platform: string): string | undefined {
	return chordOn(id, platform, { apple: "⌘", other: "Ctrl" })?.join(" ");
}

/** The key that runs `id` on `platform`, in `aria-keyshortcuts` syntax. */
export function commandAriaKeyShortcuts(id: CommandId, platform: string): string | undefined {
	return chordOn(id, platform, { apple: "Meta", other: "Control" })?.join("+");
}

export const THEME_COMMANDS = {
	"theme-system": "system",
	"theme-light": "light",
	"theme-dark": "dark",
} as const satisfies Partial<Record<CommandId, ThemeMode>>;

/** The theme `id` switches to, for a surface that marks the current one. */
export function commandThemeMode(id: CommandId): ThemeMode | undefined {
	return (THEME_COMMANDS as Partial<Record<CommandId, ThemeMode>>)[id];
}
