import { useSelector } from "@tanstack/react-store";
import { type CommandFacts, type CommandId, COMMANDS } from "../../../shared/commands.js";
import type { AppState, BrowseLocation, BrowseTabState, ConnectionMetadata, ObjectRow } from "../../../shared/types.js";
import { refreshBuckets } from "../app/buckets/bucketList.js";
import { openManualBucketDialog } from "../app/buckets/manualBucket.js";
import {
	openConnectionEditor,
	openNewConnectionDialog,
	testConnectionFromEditor,
} from "../app/connections/connectionEditor.js";
import { loadImportCandidates } from "../app/connections/connectionImport.js";
import { focusFilterInput, focusPathInput } from "../app/focusTargets.js";
import { calculateFolderSize } from "../app/objects/folderSize.js";
import { refreshPrefix } from "../app/prefixes/prefixListing.js";
import { openMetadataDialog, openPresignDialog, openTagsDialog } from "../components/browser/details/objectDetails.js";
import { navigateHistory, navigateUp, openFolderInNewTab } from "../components/browser/navigation/browserNavigation.js";
import { openCreateObjectDialog } from "../components/browser/object-actions/create/objectCreation.js";
import { requestDelete } from "../components/browser/object-actions/delete/objectDelete.js";
import { previewObject } from "../components/browser/preview/objectPreview.js";
import { clearSelectedRows, selectAllLoaded } from "../components/browser/selection/objectSelection.js";
import { closeActiveTab, openNewTab } from "../components/chrome/tabLifecycle.js";
import { setDiagnosticsOpen, toggleInspector, toggleTransferDrawer } from "../components/chrome/workspaceLayout.js";
import { openRenameDialog } from "../components/dialogs/objectRename.js";
import { requestDownload } from "../components/transfers/downloadActions.js";
import { requestUpload } from "../components/transfers/uploadActions.js";
import { openCommandPalette } from "../state/commandPaletteStore.js";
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
import { setThemeMode, type ThemeMode } from "../state/themeModeStore.js";
import { copySelection } from "./clipboard.js";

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
		backDestination: namesBucket(tab?.historyBack?.at(-1)),
		forwardDestination: namesBucket(tab?.historyForward?.at(-1)),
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

function namesBucket(location?: BrowseLocation): boolean {
	return Boolean(location?.connectionId && location.bucket);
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

const THEME_COMMANDS = {
	"theme-system": "system",
	"theme-light": "light",
	"theme-dark": "dark",
} as const satisfies Partial<Record<CommandId, ThemeMode>>;

/** The theme `id` switches to, for a surface that marks the current one. */
export function commandThemeMode(id: CommandId): ThemeMode | undefined {
	return (THEME_COMMANDS as Partial<Record<CommandId, ThemeMode>>)[id];
}

// What each command does. A command that needs something the context may lack
// (a tab, a connection, a row) does nothing without it: surfaces do not ask
// whether a command applies before running it, so a native menu click or a key
// press that arrives after the workspace has moved on is harmless.
const COMMAND_RUNNERS: Record<CommandId, (context: CommandContext) => unknown> = {
	"command-palette": () => openCommandPalette(),

	"new-connection": () => openNewConnectionDialog(),
	"edit-connection": ({ connection }) => connection && openConnectionEditor(connection),
	"test-active-connection": async ({ connection }) => {
		if (connection) {
			openConnectionEditor(connection);
			await testConnectionFromEditor(connection);
		}
	},
	"add-manual-bucket": () => openManualBucketDialog("command-palette"),
	"refresh-buckets": ({ connection }) => connection && refreshBuckets(connection),
	"import-connections": ({ importAvailable }) => importAvailable && loadImportCandidates(),

	"new-tab": () => openNewTab(),
	"close-tab": () => closeActiveTab(),

	back: () => navigateHistory("back"),
	forward: () => navigateHistory("forward"),
	up: () => navigateUp(),
	"focus-path": () => focusPathInput(),
	"focus-filter": () => focusFilterInput(),
	refresh: ({ tab }) => tab && refreshPrefix(tab),

	"toggle-inspector": () => toggleInspector(),
	"toggle-transfers": () => toggleTransferDrawer(),
	"toggle-diagnostics": ({ layout }) => layout && setDiagnosticsOpen(!layout.diagnosticsOpen),
	"open-diagnostics": () => setDiagnosticsOpen(true),
	"close-diagnostics": () => setDiagnosticsOpen(false),
	"theme-system": () => setThemeMode(THEME_COMMANDS["theme-system"]),
	"theme-light": () => setThemeMode(THEME_COMMANDS["theme-light"]),
	"theme-dark": () => setThemeMode(THEME_COMMANDS["theme-dark"]),

	"select-all": () => selectAllLoaded(),
	"clear-selection": () => clearSelectedRows(),
	upload: () => requestUpload(),
	"new-folder": ({ source }) => openCreateObjectDialog("folder", source),
	"new-text-file": ({ source }) => openCreateObjectDialog("text-file", source),

	download: ({ rows, source }) => requestDownload(false, rows, source),
	"download-options": ({ rows, source }) => requestDownload(true, rows, source),
	"copy-key": ({ rows, source }) => copySelection("key", rows, source),
	"copy-uri": ({ rows, source }) => copySelection("uri", rows, source),
	"copy-public-url": ({ rows, source }) => copySelection("public-url", rows, source),
	"rename-selection": ({ rows, source }) => openRenameDialog(rows, source, "move", "single-object"),
	"move-selection": ({ rows, source }) => openRenameDialog(rows, source),
	"copy-selection": ({ rows, source }) => openRenameDialog(rows, source, "copy"),
	"delete-selection": ({ rows, source }) => requestDelete(rows, source),
	"calculate-folder-size": ({ rows, source }) => calculateFolderSize(rows, source),
	"open-folder-in-new-tab": ({ rows: [row] }) => row?.type === "prefix" && openFolderInNewTab(row),
	"preview-object": ({ rows: [row] }) => row && previewObject(row.key),
	"edit-tags": ({ rows: [row] }) => row && openTagsDialog(row.key),
	"edit-metadata": ({ rows: [row] }) => row && openMetadataDialog(row.key),
	"presign-object": ({ rows: [row] }) => row && openPresignDialog(row.key),
};

/** Runs `id` in `context` (default: the workspace as it is now); resolves when the command's own work has. */
export async function runCommand(id: CommandId, context = currentCommandContext()): Promise<void> {
	await COMMAND_RUNNERS[id](context);
}
