import { isRecord } from "./guards.js";

// The command catalogue: what each user command is called, which key runs it
// and when it is available, declared once. Every surface that offers commands
// (the native menu in the main process; the palette, window shortcuts, context
// menus, toolbar and inspector in the renderer) projects from it: a surface owns which
// commands it shows, in what order and with what chrome, and nothing else.
// What a command runs is bound to its id in the renderer
// (`renderer/src/features/commands/commands.ts`), the only process that can run it.

/**
 * What commands are judged by. The renderer derives the facts from its stores
 * and focus and pushes them, whole, to the main process, which enables native
 * menu items with the same rules the renderer's surfaces use.
 */
export interface CommandFacts {
	/** The renderer has loaded its snapshot. */
	ready: boolean;
	/** A dialog, menu, sheet, the palette or a preview holds the keyboard. */
	transientSurfaceOpen: boolean;
	activeTab: boolean;
	/** The active tab names a connection. */
	tabConnection: boolean;
	/** That connection still exists: a tab left on a removed connection has `tabConnection` only. */
	activeConnection: boolean;
	bucketOpen: boolean;
	importAvailable: boolean;
	loadedRowCount: number;
	selectedRowCount: number;
	selectedPrefixCount: number;
	/** The tab remembers selected keys, whether or not their rows are loaded. */
	selectionStored: boolean;
	/** Keyboard focus is in the object workspace and not in a text field. */
	objectContextFocused: boolean;
	/**
	 * The tab holds history that way. Looser than `backDestination`: a tab restored from the state
	 * file keeps its history even when it names no bucket, and the native menu follows this fact.
	 */
	canGoBack: boolean;
	canGoForward: boolean;
	/** The nearest history entry that way names a connection and a bucket. */
	backDestination: boolean;
	forwardDestination: boolean;
	canGoUp: boolean;
	inspectorOpen: boolean;
	transferDrawerOpen: boolean;
	diagnosticsOpen: boolean;
	downloadPending: boolean;
	/** A selected folder's size is already being calculated. */
	folderSizePending: boolean;
}

/** The facts before the renderer has reported any: nothing is available. */
export const NO_COMMAND_FACTS: CommandFacts = {
	ready: false,
	transientSurfaceOpen: false,
	activeTab: false,
	tabConnection: false,
	activeConnection: false,
	bucketOpen: false,
	importAvailable: false,
	loadedRowCount: 0,
	selectedRowCount: 0,
	selectedPrefixCount: 0,
	selectionStored: false,
	objectContextFocused: false,
	canGoBack: false,
	canGoForward: false,
	backDestination: false,
	forwardDestination: false,
	canGoUp: false,
	inspectorOpen: false,
	transferDrawerOpen: false,
	diagnosticsOpen: false,
	downloadPending: false,
	folderSizePending: false,
};

/** Accepts `value` when it has every fact, each of its declared kind; counts are non-negative integers. */
export function parseCommandFacts(value: unknown): CommandFacts | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	for (const [name, initial] of Object.entries(NO_COMMAND_FACTS)) {
		const fact = value[name];
		if (typeof fact !== typeof initial || (typeof fact === "number" && !(Number.isSafeInteger(fact) && fact >= 0))) {
			return undefined;
		}
	}
	return value as unknown as CommandFacts;
}

export interface KeyBinding {
	/**
	 * Electron accelerator syntax. The native menu item carries it as is; the
	 * palette's hint and the renderer's key matching are derived from it.
	 */
	chord: string;
	/**
	 * Where the renderer's window listener answers the chord. Absent: only the
	 * native accelerator does, or a dedicated handler (Ctrl/Cmd+K, Space).
	 * - `objects`: while focus is in the object workspace and outside text
	 *   fields. The native menu item is disabled elsewhere too, which leaves
	 *   Ctrl+C, Ctrl+A and Delete their native meaning there.
	 * - `outside-text`: unless the key was pressed in a text field. The native
	 *   accelerator makes no such check.
	 * - `anywhere`.
	 */
	scope?: "anywhere" | "objects" | "outside-text";
	/**
	 * The window listener takes the key press whenever the scope matches, without
	 * asking whether the command applies; the command then finds nothing to do.
	 */
	alwaysClaimed?: true;
	/** A second key, answered by the window listener only and only unmodified. */
	alias?: string;
}

interface CommandBlock {
	reason?: string;
	/** The wording where the selection is already in view (its context menu), where that differs. */
	shortReason?: string;
	/** The command itself is what is in progress. */
	busy?: true;
}

type FactRule = (facts: CommandFacts) => boolean;

interface CommandSpec {
	/** A function where the name is the state the command switches to. */
	label: string | ((facts: CommandFacts) => string);
	/** The native menu's wording, where it differs. */
	menuLabel?: string;
	/** The wording where the selection is already in view (its context menu, the inspector), where it differs. */
	shortLabel?: string;
	/** The toolbar's wording, where it differs. */
	toolbarLabel?: CommandSpec["label"];
	key?: KeyBinding;
	/** Whether the command has something to act on. Absent: always. */
	applies?: FactRule;
	/** The palette's own rule for listing the command, where it is not `applies`. */
	paletteLists?: FactRule;
	/** The toolbar's own rule for enabling the command's control, where it is not `applies`. */
	toolbarEnables?: FactRule;
	/** Why the command cannot run although it applies: surfaces show it disabled. */
	blocked?: (facts: CommandFacts) => CommandBlock | undefined;
}

const always: FactRule = () => true;
const hasSelection: FactRule = (facts) => facts.selectedRowCount > 0;
const oneObjectSelected: FactRule = (facts) => facts.selectedRowCount === 1 && facts.selectedPrefixCount === 0;
const oneFolderSelected: FactRule = (facts) => facts.selectedRowCount === 1 && facts.selectedPrefixCount === 1;

function showOrHide(panel: string, isOpen: FactRule): (facts: CommandFacts) => string {
	return (facts) => `${isOpen(facts) ? "Hide" : "Show"} ${panel}`;
}

const CATALOGUE = {
	"command-palette": { label: "Show All Commands…", key: { chord: "CmdOrCtrl+K" } },

	"new-connection": { label: "New Connection", menuLabel: "New Connection…", key: { chord: "CmdOrCtrl+N" } },
	"edit-connection": {
		label: "Edit Active Connection",
		menuLabel: "Edit Active Connection…",
		applies: (facts) => facts.activeConnection,
		paletteLists: (facts) => facts.tabConnection,
	},
	"test-active-connection": { label: "Test Active Connection", applies: (facts) => facts.tabConnection },
	"add-manual-bucket": { label: "Add Manual Bucket", applies: (facts) => facts.tabConnection },
	"refresh-buckets": { label: "Refresh Buckets", applies: (facts) => facts.tabConnection },
	"import-connections": {
		label: "Import Connections",
		menuLabel: "Import Connections…",
		applies: (facts) => facts.importAvailable,
	},

	"new-tab": { label: "New Tab", toolbarLabel: "New tab", key: { chord: "CmdOrCtrl+T" } },
	"close-tab": {
		label: "Close Tab",
		key: { chord: "CmdOrCtrl+W", scope: "outside-text", alwaysClaimed: true },
		applies: (facts) => facts.activeTab,
	},

	back: {
		label: "Back",
		key: { chord: "Alt+Left" },
		applies: (facts) => facts.canGoBack,
		toolbarEnables: (facts) => facts.bucketOpen && facts.backDestination,
	},
	forward: {
		label: "Forward",
		key: { chord: "Alt+Right" },
		applies: (facts) => facts.canGoForward,
		toolbarEnables: (facts) => facts.bucketOpen && facts.forwardDestination,
	},
	up: {
		label: "Up One Level",
		toolbarLabel: "Up one level",
		key: { chord: "Alt+Up" },
		applies: (facts) => facts.canGoUp,
		toolbarEnables: (facts) => facts.bucketOpen && facts.canGoUp,
	},
	"focus-path": {
		label: "Focus Path Bar",
		menuLabel: "Focus Location",
		key: { chord: "CmdOrCtrl+L", scope: "anywhere", alwaysClaimed: true },
		applies: (facts) => facts.activeConnection,
		paletteLists: (facts) => facts.tabConnection,
	},
	"focus-filter": { label: "Focus Filter", key: { chord: "CmdOrCtrl+F", scope: "outside-text" } },
	refresh: {
		label: "Refresh",
		menuLabel: "Refresh Objects",
		toolbarLabel: "Refresh objects",
		key: { chord: "CmdOrCtrl+R", alias: "F5", scope: "anywhere", alwaysClaimed: true },
		applies: (facts) => facts.bucketOpen,
		paletteLists: always,
		toolbarEnables: always,
	},

	"toggle-inspector": {
		label: showOrHide("Inspector", (facts) => facts.inspectorOpen),
		toolbarLabel: showOrHide("inspector", (facts) => facts.inspectorOpen),
		key: { chord: "CmdOrCtrl+I", scope: "outside-text" },
	},
	"toggle-transfers": {
		label: showOrHide("Activity", (facts) => facts.transferDrawerOpen),
		toolbarLabel: showOrHide("activity", (facts) => facts.transferDrawerOpen),
	},
	"toggle-diagnostics": { label: showOrHide("Diagnostics", (facts) => facts.diagnosticsOpen) },
	"open-diagnostics": {
		label: "Open Diagnostics",
		toolbarLabel: "Open diagnostics",
		applies: (facts) => !facts.diagnosticsOpen,
		toolbarEnables: always,
	},
	"close-diagnostics": { label: "Close Diagnostics", applies: (facts) => facts.diagnosticsOpen },
	"theme-system": { label: "Use System Theme" },
	"theme-light": { label: "Use Light Theme" },
	"theme-dark": { label: "Use Dark Theme" },

	"select-all": {
		label: "Select All Loaded",
		menuLabel: "Select All Loaded Rows",
		key: { chord: "CmdOrCtrl+A", scope: "objects", alwaysClaimed: true },
		applies: (facts) => facts.loadedRowCount > 0,
		paletteLists: always,
	},
	"clear-selection": {
		label: "Clear Selection",
		key: { chord: "Escape", scope: "outside-text" },
		applies: (facts) => facts.selectionStored,
	},
	upload: {
		label: "Upload Files or Folders",
		menuLabel: "Upload Files or Folders…",
		toolbarLabel: "Upload files or folders",
		key: { chord: "CmdOrCtrl+U", scope: "objects", alwaysClaimed: true },
		applies: (facts) => facts.bucketOpen,
	},
	"new-folder": { label: "New Folder", applies: (facts) => facts.bucketOpen },
	"new-text-file": { label: "New Text File", applies: (facts) => facts.bucketOpen },

	download: {
		label: "Download Selection",
		shortLabel: "Download",
		key: { chord: "CmdOrCtrl+D", scope: "objects", alwaysClaimed: true },
		applies: hasSelection,
		blocked: (facts) =>
			facts.downloadPending ? { reason: "Preparing download.", shortReason: "Preparing…", busy: true } : undefined,
	},
	"download-options": {
		label: "Download Options",
		applies: hasSelection,
		blocked: (facts) => (facts.downloadPending ? {} : undefined),
	},
	"copy-key": {
		label: "Copy Keys",
		menuLabel: "Copy Selected Keys",
		key: { chord: "CmdOrCtrl+C", scope: "objects", alwaysClaimed: true },
		applies: hasSelection,
	},
	"copy-uri": {
		label: "Copy S3 URIs",
		menuLabel: "Copy Selected S3 URIs",
		key: { chord: "CmdOrCtrl+Shift+C", scope: "objects", alwaysClaimed: true },
		applies: hasSelection,
		blocked: (facts) => (facts.bucketOpen ? undefined : { reason: "Bucket required." }),
	},
	"copy-public-url": { label: "Copy public URL", applies: oneObjectSelected },
	// F2 renames in place; moving is a different command, without a key.
	"rename-selection": { label: "Rename Selection…", key: { chord: "F2", scope: "objects" }, applies: hasSelection },
	"move-selection": { label: "Move selection", applies: hasSelection },
	"copy-selection": { label: "Copy selection", applies: hasSelection },
	"delete-selection": {
		label: "Delete Selection",
		menuLabel: "Delete Selection…",
		shortLabel: "Delete",
		key: { chord: "Delete", scope: "objects" },
		applies: hasSelection,
	},
	"calculate-folder-size": {
		label: (facts) => (facts.selectedPrefixCount === 1 ? "Calculate Folder Size" : "Calculate Folder Sizes"),
		applies: (facts) => facts.selectedPrefixCount > 0,
		blocked: (facts) => (facts.folderSizePending ? { reason: "Already calculating.", busy: true } : undefined),
	},
	"open-folder-in-new-tab": { label: "Open in New Tab", applies: oneFolderSelected },
	"preview-object": {
		label: "Preview Object",
		shortLabel: "Preview",
		key: { chord: "Space" },
		applies: oneObjectSelected,
	},
	"edit-tags": { label: "Edit Tags", applies: oneObjectSelected },
	"edit-metadata": { label: "Rewrite metadata", applies: oneObjectSelected },
	"presign-object": { label: "Create Presigned URL", applies: oneObjectSelected },
} satisfies Record<string, CommandSpec>;

export type CommandId = keyof typeof CATALOGUE;

export const COMMANDS: Readonly<Record<CommandId, CommandSpec>> = CATALOGUE;

export function commandLabel(id: CommandId, facts: CommandFacts, wording?: "menu" | "short" | "toolbar"): string {
	const spec = COMMANDS[id];
	const label = (wording && spec[`${wording}Label`]) ?? spec.label;
	return typeof label === "function" ? label(facts) : label;
}

export function commandApplies(id: CommandId, facts: CommandFacts): boolean {
	return COMMANDS[id].applies?.(facts) ?? true;
}

export function commandBlock(id: CommandId, facts: CommandFacts): CommandBlock | undefined {
	return COMMANDS[id].blocked?.(facts);
}
