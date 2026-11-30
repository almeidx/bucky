import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import {
	commandApplies,
	type CommandFacts,
	type CommandId,
	COMMANDS,
	type KeyBinding,
	type NativeMenuCommand,
} from "../../../../shared/commands.js";
import type { ObjectRow } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import { objectTableRef } from "../../app/focusTargets.js";
import { isPreviewableObjectRow } from "../../app/state/appCollectionState.js";
import {
	type CommandContext,
	commandFacts,
	currentCommandContext,
	hasActiveObjectSelection,
	isEditableTarget,
	isObjectContextKeyboardFocus,
	runCommand,
	useCommandContext,
} from "../../commands/commands.js";
import { useControlOrMetaHotkeys } from "../../shortcuts/useControlOrMetaHotkeys.js";
import { isCommandPaletteOpen, useCommandPaletteOpen } from "../../state/commandPaletteStore.js";
import {
	isBucketContextMenuOpen,
	isContextMenuOpen,
	useBucketContextMenuOpen,
	useContextMenuOpen,
} from "../../state/contextMenuStore.js";
import { isDialogOpen, useDialogState } from "../../state/dialogStore.js";
import { isObjectPreviewOpen, useObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import { getRendererLayout, useRendererDiagnosticsOpen } from "../../state/rendererSnapshotStore.js";
import { isPreviewRequestOpen, usePreviewRequest } from "../../state/requestLifecycleStore.js";
import { navigateFromMouseButton, suppressNativeHistoryNavigation } from "../browser/navigation/browserNavigation.js";
import { currentKeyboardRowIndex } from "../browser/selection/objectSelection.js";
import { useBrowserViewModel } from "../browser/shell/useBrowserViewModel.js";

// The app's window-level input: keyboard shortcuts, native menu commands and
// the mouse back/forward buttons. It is mounted beside the shell rather than in
// it for two reasons. Shortcuts and the native menu re-render whenever a
// transient surface opens (`useHotkeys` is enabled from that state, and the
// native menu pushes its enablement to the main process), which must not
// re-render the shell. And the native menu listener has to be registered while
// the boot screen is up, so commands sent before the snapshot loads are
// received and ignored rather than missed. The component renders nothing.
export function AppInteractionEffects(): null {
	const context = useCommandContext();
	const transientSurfaceOpen = isAppTransientSurfaceOpen(useAppTransientSurfaceState());
	useWindowShortcuts(context, transientSurfaceOpen);
	useNativeMenuFacts(context, transientSurfaceOpen);
	useEffect(() => buckyApi().onNativeMenuCommand((command) => void runNativeMenuCommand(command)), []);
	useBrowserHistoryMouseButtons();
	return null;
}

// The surfaces that take over the keyboard while they are open: app commands
// from shortcuts and the native menu are suppressed until they close.
export interface AppTransientSurfaceState {
	bucketContextMenuOpen: boolean;
	contextMenuOpen: boolean;
	diagnosticsOpen: boolean;
	dialogOpen: boolean;
	paletteOpen: boolean;
	previewOverlayOpen: boolean;
}

const OPEN_TRANSIENT_SURFACE_SELECTOR = [
	'[data-slot="alert-dialog-content"][data-open]',
	'[data-slot="context-menu-content"][data-open]',
	'[data-slot="dialog-content"][data-open]',
	'[data-slot="dropdown-menu-content"][data-open]',
	'[data-slot="sheet-content"][data-open]',
].join(",");

export function isAppTransientSurfaceOpen({
	bucketContextMenuOpen,
	contextMenuOpen,
	diagnosticsOpen,
	dialogOpen,
	paletteOpen,
	previewOverlayOpen,
}: AppTransientSurfaceState): boolean {
	return bucketContextMenuOpen || contextMenuOpen || diagnosticsOpen || dialogOpen || paletteOpen || previewOverlayOpen;
}

export function hasOpenAppTransientSurfaceElement(root: ParentNode | null): boolean {
	return Boolean(root?.querySelector(OPEN_TRANSIENT_SURFACE_SELECTOR));
}

/** The store-tracked surfaces, subscribed: the caller re-renders when one opens or closes. */
function useAppTransientSurfaceState(): AppTransientSurfaceState {
	const bucketContextMenuOpen = useBucketContextMenuOpen();
	const contextMenuOpen = useContextMenuOpen();
	const diagnosticsOpen = useRendererDiagnosticsOpen();
	const dialogOpen = useDialogState().kind !== "none";
	const paletteOpen = useCommandPaletteOpen();
	const previewOpen = useObjectPreviewOpen();
	const previewRequest = usePreviewRequest();
	return {
		bucketContextMenuOpen,
		contextMenuOpen,
		diagnosticsOpen,
		dialogOpen,
		paletteOpen,
		previewOverlayOpen: Boolean(previewOpen || previewRequest),
	};
}

/** Whether any transient surface is open right now, in the stores or in the document. */
function isAnyAppTransientSurfaceOpen(): boolean {
	return (
		isAppTransientSurfaceOpen({
			bucketContextMenuOpen: isBucketContextMenuOpen(),
			contextMenuOpen: isContextMenuOpen(),
			diagnosticsOpen: Boolean(getRendererLayout()?.diagnosticsOpen),
			dialogOpen: isDialogOpen(),
			paletteOpen: isCommandPaletteOpen(),
			previewOverlayOpen: isObjectPreviewOpen() || isPreviewRequestOpen(),
		}) || hasOpenAppTransientSurfaceElement(typeof document === "undefined" ? null : document)
	);
}

export interface KeyPress {
	altKey: boolean;
	ctrlKey: boolean;
	key: string;
	metaKey: boolean;
	shiftKey: boolean;
	target: EventTarget | null;
}

interface WindowKeyPress {
	/** The workspace as the render that registered the listener saw it. */
	context: CommandContext;
	event: KeyPress;
	keyboardRowIndex?: number;
	/** Focus is inside the object workspace. */
	objectScopeFocused: boolean;
	tableHasKeyboardFocus: boolean;
	transientSurfaceOpen: boolean;
	visibleRows: readonly ObjectRow[];
}

interface WindowShortcutPlan {
	/** `rows`, where given, are what the command acts on instead of the selection. */
	commands: readonly { command: CommandId; rows?: ObjectRow[] }[];
	preventDefault: boolean;
}

interface Chord {
	key: string;
	primaryModifier: boolean;
	shift: boolean;
}

function parseChord(chord: string): Chord {
	const parts = chord.split("+");
	return {
		key: parts.at(-1) ?? "",
		primaryModifier: parts.includes("CmdOrCtrl"),
		shift: parts.includes("Shift"),
	};
}

// Kept as found: Ctrl and Cmd both count as the primary modifier on every
// platform, and Alt is never looked at.
function isPressed(chord: Chord, event: KeyPress): boolean {
	if (chord.primaryModifier && !event.ctrlKey && !event.metaKey) {
		return false;
	}
	if (chord.key === "Space") {
		return event.key === " " || event.key === "Spacebar";
	}
	return chord.key.length === 1 ? event.key.toLowerCase() === chord.key.toLowerCase() : event.key === chord.key;
}

const WINDOW_BINDINGS = (Object.keys(COMMANDS) as CommandId[]).flatMap((command) => {
	const key = COMMANDS[command].key;
	return key?.scope ? [{ chord: parseChord(key.chord), command, key }] : [];
});

function pressedBindings(event: KeyPress): typeof WINDOW_BINDINGS {
	if (isAliasPress(event)) {
		return WINDOW_BINDINGS.filter((binding) => binding.key.alias === event.key);
	}
	const pressed = WINDOW_BINDINGS.filter((binding) => isPressed(binding.chord, event));
	// Shift only tells two bindings of the same key apart (Ctrl+C, Ctrl+Shift+C);
	// a key without a Shift variant answers with Shift held too.
	const exact = pressed.filter((binding) => binding.chord.shift === event.shiftKey);
	return exact.length > 0 ? exact : pressed.filter((binding) => !binding.chord.shift);
}

function isAliasPress(event: KeyPress): boolean {
	return (
		!event.altKey &&
		!event.ctrlKey &&
		!event.metaKey &&
		!event.shiftKey &&
		WINDOW_BINDINGS.some((binding) => binding.key.alias === event.key)
	);
}

/** Decides which commands a keydown on the window runs and whether it swallows the browser default. */
export function resolveWindowShortcut(press: WindowKeyPress): WindowShortcutPlan {
	const { context, event } = press;
	if (press.transientSurfaceOpen) {
		// An alias (F5) is swallowed whatever is open.
		return { commands: [], preventDefault: isAliasPress(event) };
	}
	const outsideText = !isEditableTarget(event.target);
	const facts = commandFacts(context, {
		objectContextFocused: press.objectScopeFocused && outsideText,
		transientSurfaceOpen: false,
	});
	const inScope = (scope: KeyBinding["scope"]): boolean =>
		scope === "anywhere" || (scope === "objects" ? facts.objectContextFocused : outsideText);
	const commands: WindowShortcutPlan["commands"][number][] = pressedBindings(event)
		.filter(({ command, key }) => inScope(key.scope) && (key.alwaysClaimed || commandApplies(command, facts)))
		.map(({ command }) => ({ command }));
	let preventDefault = commands.length > 0;

	const previewKey = COMMANDS["preview-object"].key;
	if (previewKey && isPressed(parseChord(previewKey.chord), event) && outsideText) {
		const preview = resolvePreviewShortcut({
			activeTab: context.tab,
			keyboardRowIndex: press.keyboardRowIndex,
			selectedRows: context.rows,
			tableHasKeyboardFocus: press.tableHasKeyboardFocus,
			visibleRows: press.visibleRows,
		});
		preventDefault ||= preview.preventDefault;
		if (preview.row) {
			commands.push({ command: "preview-object", rows: [preview.row] });
		}
	}
	return { commands, preventDefault };
}

interface PreviewShortcutResolutionOptions {
	activeTab?: CommandContext["tab"];
	keyboardRowIndex?: number;
	selectedRows: readonly ObjectRow[];
	tableHasKeyboardFocus: boolean;
	visibleRows: readonly ObjectRow[];
}

interface PreviewShortcutResolution {
	preventDefault: boolean;
	row?: ObjectRow;
}

/**
 * Space previews the one selected object, or else the row under keyboard focus
 * in the table. It is swallowed whenever there is a selection or the table has
 * focus, previewable row or not, so that it never scrolls the listing.
 */
export function resolvePreviewShortcut({
	activeTab,
	keyboardRowIndex,
	selectedRows,
	tableHasKeyboardFocus,
	visibleRows,
}: PreviewShortcutResolutionOptions): PreviewShortcutResolution {
	const selected = selectedRows.length === 1 ? selectedRows[0] : undefined;
	const keyboardRow = tableHasKeyboardFocus && activeTab ? visibleRows[keyboardRowIndex ?? 0] : undefined;
	const row = [selected, keyboardRow].find(isPreviewableObjectRow);
	return {
		preventDefault: Boolean(row || hasActiveObjectSelection(activeTab) || tableHasKeyboardFocus),
		...(row ? { row } : {}),
	};
}

export function isTableKeyboardFocus(activeElement: Element | null, tableElement: HTMLElement | null): boolean {
	return Boolean(activeElement && tableElement?.contains(activeElement));
}

/**
 * Registers the keys the renderer answers itself: Ctrl/Cmd+K for the palette
 * and every command whose key binding has a window scope.
 */
function useWindowShortcuts(context: CommandContext, transientSurfaceOpen: boolean): void {
	const { visibleRows } = useBrowserViewModel();
	const root = typeof document === "undefined" ? null : document;

	// Kept as found: the palette key goes through the hotkey manager rather than
	// the listener below.
	useControlOrMetaHotkeys(
		parseChord(COMMANDS["command-palette"].key?.chord ?? "").key,
		() => {
			if (!transientSurfaceOpen && !hasOpenAppTransientSurfaceElement(root)) {
				void runCommand("command-palette");
			}
		},
		{ enabled: !transientSurfaceOpen, stopPropagation: false, target: root },
	);

	// No dependency list by design: the listener is replaced after every render
	// and judges a key press by that render's state.
	useEffect(() => {
		const listener = (event: globalThis.KeyboardEvent): void => {
			const tableHasKeyboardFocus = isTableKeyboardFocus(document.activeElement, objectTableRef.current);
			const plan = resolveWindowShortcut({
				context,
				event,
				keyboardRowIndex: context.tab && tableHasKeyboardFocus ? currentKeyboardRowIndex(context.tab) : undefined,
				objectScopeFocused: isObjectContextKeyboardFocus(document.activeElement),
				tableHasKeyboardFocus,
				// Kept as found: only this listener also counts a preview overlay
				// element that is in the document without being marked open.
				transientSurfaceOpen:
					transientSurfaceOpen ||
					Boolean(document.querySelector("[data-preview-overlay]")) ||
					hasOpenAppTransientSurfaceElement(document),
				visibleRows,
			});
			if (plan.preventDefault) {
				event.preventDefault();
			}
			for (const { command, rows } of plan.commands) {
				void runCommand(command, rows ? { ...currentCommandContext(), rows } : undefined);
			}
		};
		window.addEventListener("keydown", listener);
		return () => window.removeEventListener("keydown", listener);
	});
}

/** The command facts as the native menu needs them: with the keyboard's whereabouts, which only the document knows. */
export function nativeMenuFacts(
	context: CommandContext,
	transientSurfaceOpen: boolean,
	activeElement: Element | null,
	root: ParentNode | null,
): CommandFacts {
	return commandFacts(context, {
		objectContextFocused: isObjectContextKeyboardFocus(activeElement) && !isEditableTarget(activeElement),
		transientSurfaceOpen: transientSurfaceOpen || hasOpenAppTransientSurfaceElement(root),
	});
}

/** Pushes the command facts to the main process after every render and focus change that alters them. */
function useNativeMenuFacts(context: CommandContext, transientSurfaceOpen: boolean): void {
	const latest = { context, transientSurfaceOpen };
	const latestRef = useRef(latest);
	const lastFactsKeyRef = useRef("");
	useLayoutEffect(() => {
		latestRef.current = latest;
	});

	const syncFacts = useCallback((): void => {
		const root = typeof document === "undefined" ? null : document;
		const { context, transientSurfaceOpen } = latestRef.current;
		const facts = nativeMenuFacts(context, transientSurfaceOpen, root?.activeElement ?? null, root);
		const factsKey = JSON.stringify(facts);
		if (lastFactsKeyRef.current !== factsKey) {
			lastFactsKeyRef.current = factsKey;
			buckyApi().setNativeMenuState(facts);
		}
	}, []);

	useEffect(syncFacts);

	useEffect(() => {
		if (typeof document === "undefined") {
			return;
		}
		let mounted = true;
		const syncAfterFocusChange = (): void => {
			queueMicrotask(() => {
				if (mounted) {
					syncFacts();
				}
			});
		};
		document.addEventListener("focusin", syncAfterFocusChange);
		document.addEventListener("focusout", syncAfterFocusChange);
		return () => {
			mounted = false;
			document.removeEventListener("focusin", syncAfterFocusChange);
			document.removeEventListener("focusout", syncAfterFocusChange);
		};
	}, [syncFacts]);
}

/** Runs a command the native menu sent, unless a transient surface has taken the keyboard since. */
export async function runNativeMenuCommand(command: NativeMenuCommand): Promise<void> {
	if (!isAnyAppTransientSurfaceOpen()) {
		await runCommand(command);
	}
}

function useBrowserHistoryMouseButtons(): void {
	useEffect(() => {
		window.addEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
		window.addEventListener("mouseup", navigateFromMouseButton, { capture: true });
		window.addEventListener("auxclick", navigateFromMouseButton, { capture: true });
		return () => {
			window.removeEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
			window.removeEventListener("mouseup", navigateFromMouseButton, { capture: true });
			window.removeEventListener("auxclick", navigateFromMouseButton, { capture: true });
		};
	}, []);
}
