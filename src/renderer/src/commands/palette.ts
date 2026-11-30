import { commandBlock, type CommandFacts, type CommandId, commandLabel, COMMANDS } from "../../../shared/commands.js";
import { getProviderTemplate } from "../../../shared/providerTemplates.js";
import type { BucketSummary, ConnectionId, RendererConnectionMetadata } from "../../../shared/types.js";
import { jumpPath } from "../app/direct-jump/directJump.js";
import { chooseBucket, selectConnection } from "../components/chrome/sidebarNavigation.js";
import { completeCommandPaletteAction } from "../state/commandPaletteStore.js";
import type { ThemeMode } from "../state/themeModeStore.js";
import { type CommandContext, commandFacts, commandThemeMode, runCommand } from "./commands.js";

export interface PaletteAction {
	current?: boolean;
	disabled?: boolean;
	disabledReason?: string;
	keywords?: readonly string[];
	value: string;
	label: string;
	metadata?: string;
	pending?: boolean;
}

export const PALETTE_ACTION_GROUPS = ["Workspace", "Connections", "View", "Objects", "Selection", "Locations"] as const;

type PaletteActionGroup = (typeof PALETTE_ACTION_GROUPS)[number];

interface PaletteEntry {
	command: CommandId;
	group: PaletteActionGroup;
	/** The item's value, where it is not the command id. */
	value?: string;
	/** Search vocabulary beyond the label. */
	keywords?: readonly string[];
	description?: string;
	/** The command whose key the item advertises, where it is not its own. */
	hintFrom?: CommandId;
	/** What the palette adds once the command has run. */
	afterwards?: () => void;
}

// The commands the palette offers, in listing order.
const PALETTE_ENTRIES: readonly PaletteEntry[] = [
	{ command: "refresh", group: "Workspace", keywords: ["reload"] },
	{ command: "new-tab", group: "Workspace", afterwards: focusActiveTabSoon },
	{ command: "close-tab", group: "Workspace" },
	{ command: "focus-path", group: "Workspace", keywords: ["address", "location", "uri"] },

	{ command: "new-connection", group: "Connections" },
	{ command: "edit-connection", group: "Connections", value: "edit-active-connection" },
	{
		command: "test-active-connection",
		group: "Connections",
		description: "Tests saved settings; unsaved edits are excluded.",
	},
	{
		command: "add-manual-bucket",
		group: "Connections",
		description: "Pin a bucket that is not returned by the provider.",
	},
	{ command: "refresh-buckets", group: "Connections" },
	{ command: "import-connections", group: "Connections", description: "Finds AWS CLI and rclone profiles." },

	{ command: "toggle-inspector", group: "View", keywords: ["details", "sidebar"] },
	{ command: "toggle-transfers", group: "View", keywords: ["activity", "jobs", "queue"] },
	{ command: "theme-system", group: "View", keywords: ["appearance", "automatic", "mode", "operating system"] },
	{ command: "theme-light", group: "View", keywords: ["appearance", "mode"] },
	{ command: "theme-dark", group: "View", keywords: ["appearance", "mode"] },
	{ command: "close-diagnostics", group: "View", keywords: ["logs", "troubleshooting"] },
	{ command: "open-diagnostics", group: "View", keywords: ["logs", "troubleshooting"] },

	{ command: "select-all", group: "Objects" },
	{ command: "upload", group: "Objects", keywords: ["add", "send"] },

	{
		command: "download",
		group: "Selection",
		description: "Uses your saved download destination when available.",
	},
	{ command: "download-options", group: "Selection" },
	{ command: "copy-key", group: "Selection", keywords: ["clipboard", "name"] },
	{ command: "copy-uri", group: "Selection", keywords: ["clipboard", "address"] },
	{ command: "calculate-folder-size", group: "Selection" },
	{ command: "copy-selection", group: "Selection" },
	{ command: "delete-selection", group: "Selection", keywords: ["remove"] },
	// Kept as found: Move selection answers to Rename's value and advertises
	// its F2, though F2 opens the in-place rename and this opens the move dialog.
	{
		command: "move-selection",
		group: "Selection",
		value: "rename-selection",
		keywords: ["rename", "move", "f2"],
		hintFrom: "rename-selection",
	},
	{ command: "preview-object", group: "Selection", keywords: ["open", "view"] },
	{ command: "edit-tags", group: "Selection" },
	{ command: "edit-metadata", group: "Selection", description: "Rewrite metadata for the selected object." },
	{
		command: "copy-public-url",
		group: "Selection",
		keywords: ["clipboard", "browser", "link", "share"],
		description: "Copy a browser URL. The object must allow public access.",
	},
	{
		command: "presign-object",
		group: "Selection",
		keywords: ["generate", "signed", "url", "share", "link"],
		description: "Anyone with the URL can download until it expires.",
	},
];

const ENTRY_BY_VALUE = new Map(PALETTE_ENTRIES.map((entry) => [entry.value ?? entry.command, entry]));

// Entries listed per connection, bucket or typed path rather than per command:
// they are as many as there are places to go, and each carries its place's own
// label, metadata and progress. The value is the prefix plus the place.
const PLACE_ENTRIES = {
	"connection:": { group: "Connections", open: (id: string) => selectConnection(id as ConnectionId) },
	"bucket:": { group: "Locations", open: (name: string) => chooseBucket(name) },
	"jump:": { group: "Locations", open: (path: string) => jumpPath(path) },
} satisfies Record<string, { group: PaletteActionGroup; open: (place: string) => Promise<void> }>;

type PlacePrefix = keyof typeof PLACE_ENTRIES;

function placePrefix(value: string): PlacePrefix | undefined {
	return (Object.keys(PLACE_ENTRIES) as PlacePrefix[]).find((prefix) => value.startsWith(prefix));
}

export function buildPaletteActions(input: {
	buckets: readonly BucketSummary[];
	connections: readonly RendererConnectionMetadata[];
	context: CommandContext;
	includeJumpAction: boolean;
	query: string;
	openingBucket?: string;
	switchingConnectionId?: ConnectionId;
}): PaletteAction[] {
	const { tab } = input.context;
	const facts = commandFacts(input.context);
	const query = input.query.trim();
	const actions = [
		...PALETTE_ENTRIES.filter((entry) => isListed(entry.command, facts)).map((entry) => commandAction(entry, facts)),
		...input.connections.map((connection) =>
			connectionAction(connection, tab?.connectionId, input.switchingConnectionId),
		),
		...input.buckets.map((bucket) => bucketAction(bucket, tab?.bucket, input.openingBucket)),
	].filter((action) => paletteActionMatchesQuery(action, query));
	return input.includeJumpAction && query && facts.bucketOpen
		? [...actions, { value: placeValue("jump:", query), label: `Jump to Path: ${query}` }]
		: actions;
}

function isListed(command: CommandId, facts: CommandFacts): boolean {
	const { applies, paletteLists } = COMMANDS[command];
	return (paletteLists ?? applies)?.(facts) ?? true;
}

function commandAction(entry: PaletteEntry, facts: CommandFacts): PaletteAction {
	const block = commandBlock(entry.command, facts);
	return {
		value: entry.value ?? entry.command,
		label: commandLabel(entry.command, facts),
		...(block?.reason ? { disabledReason: block.reason } : block ? { disabled: true } : {}),
		...(block?.busy ? { pending: true } : {}),
	};
}

function connectionAction(
	connection: RendererConnectionMetadata,
	activeConnectionId?: ConnectionId,
	switchingConnectionId?: ConnectionId,
): PaletteAction {
	const pending = connection.id === switchingConnectionId;
	const metadata = [getProviderTemplate(connection.provider).name, connection.region, connection.maskedAccessKeyId]
		.filter(Boolean)
		.join(" · ");
	return {
		...(connection.id === activeConnectionId ? { current: true } : {}),
		keywords: ["switch", "connection"],
		value: placeValue("connection:", connection.id),
		label: connection.displayName,
		metadata: pending ? `${metadata} · Switching…` : metadata,
		...(pending ? { pending: true } : {}),
	};
}

function bucketAction(bucket: BucketSummary, activeBucket?: string, openingBucket?: string): PaletteAction {
	return {
		...(bucket.name === activeBucket ? { current: true } : {}),
		value: placeValue("bucket:", bucket.name),
		label: `Open Bucket: ${bucket.name}`,
		...(bucket.name === openingBucket ? { pending: true } : {}),
	};
}

function placeValue(prefix: PlacePrefix, place: string): string {
	return `${prefix}${place}`;
}

function paletteActionMatchesQuery(action: PaletteAction, query: string): boolean {
	const queryWords = query.toLowerCase().split(/\s+/u).filter(Boolean);
	if (queryWords.length === 0) {
		return true;
	}
	const searchableText = [
		action.label,
		action.metadata,
		action.disabledReason,
		...(action.keywords ?? []),
		...(ENTRY_BY_VALUE.get(action.value)?.keywords ?? []),
	]
		.filter(Boolean)
		.join(" ")
		.toLowerCase();
	return queryWords.every((word) => searchableText.includes(word));
}

export function paletteActionGroup(value: string): PaletteActionGroup {
	const prefix = placePrefix(value);
	return prefix ? PLACE_ENTRIES[prefix].group : (ENTRY_BY_VALUE.get(value)?.group ?? "Workspace");
}

export function paletteActionDescription(action: PaletteAction): string | undefined {
	return action.disabledReason ?? action.metadata ?? ENTRY_BY_VALUE.get(action.value)?.description;
}

export function paletteActionThemeMode(value: string): ThemeMode | undefined {
	const entry = ENTRY_BY_VALUE.get(value);
	return entry && commandThemeMode(entry.command);
}

/** The key that runs the palette item `value`, as shown on `platform`. */
export function paletteActionShortcut(value: string, platform: string): string | undefined {
	const entry = ENTRY_BY_VALUE.get(value);
	const chord = entry && COMMANDS[entry.hintFrom ?? entry.command].key?.chord;
	const primaryModifier = /Mac|iPhone|iPad/u.test(platform) ? "⌘" : "Ctrl";
	return chord
		?.split("+")
		.map((part) => (part === "CmdOrCtrl" ? primaryModifier : part))
		.join(" ");
}

/**
 * Runs the palette item `value`. The palette closes as the item runs, so the
 * connection, tab and rows it acts on are the current ones, not the ones the
 * palette listed.
 */
export async function runPaletteAction(value: string): Promise<void> {
	completeCommandPaletteAction();
	const entry = ENTRY_BY_VALUE.get(value);
	if (entry) {
		await runCommand(entry.command);
		entry.afterwards?.();
		return;
	}
	const prefix = placePrefix(value);
	if (prefix) {
		await PLACE_ENTRIES[prefix].open(value.slice(prefix.length));
	}
}

function focusActiveTabSoon(): void {
	window.setTimeout(() => {
		const activeTab = document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
		activeTab?.focus();
		activeTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
	});
}
