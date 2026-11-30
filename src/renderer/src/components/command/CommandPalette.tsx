import { useCommandState } from "cmdk";
import { SearchXIcon } from "lucide-react";
import { Fragment, useEffect, useId, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import {
	paletteActionDescription,
	paletteActionGroup,
	paletteActionShortcut,
	paletteActionThemeMode,
	PALETTE_ACTION_GROUPS,
} from "../../commands/paletteActionPresentation.js";
import { buildPaletteActions, type PaletteAction, runPaletteAction } from "../../commands/paletteActions.js";
import { useOpeningBucket, useSwitchingConnectionId } from "../../state/appUiStore.js";
import { useBuckets } from "../../state/bucketListStore.js";
import {
	closeCommandPalette,
	setCommandPaletteQuery,
	useCommandPaletteOpen,
	useCommandPaletteQuery,
	useCommandPaletteQuerySeeded,
} from "../../state/commandPaletteStore.js";
import { useSelectedObjectRows } from "../../state/objectSelectionStoreSelectors.js";
import {
	useRendererActiveTab,
	useRendererImportAvailable,
	useRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import { useDownloadAttempt, useFolderSizeRequestLifecycle } from "../../state/requestLifecycleStore.js";
import { useThemeMode, type ThemeMode } from "../../state/themeModeStore.js";
import { ThemeModeIcon } from "../theme/ThemeModeIcon.js";
import {
	Command,
	CommandDialog,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandSeparator,
	CommandShortcut,
} from "../ui/command.js";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty.js";
import { ItemContent, ItemDescription, ItemTitle } from "../ui/item.js";
import { Separator } from "../ui/separator.js";
import { Spinner } from "../ui/spinner.js";
import { rememberCommandPaletteReturnFocus, restoreCommandPaletteReturnFocus } from "./commandPaletteFocusTarget.js";

function CommandActiveDescendantSync({
	inputRef,
	resultSetKey,
}: {
	inputRef: RefObject<HTMLInputElement | null>;
	resultSetKey: string;
}): null {
	const selectedItemId = useCommandState((state) => state.selectedItemId);
	const selectedValue = useCommandState((state) => state.value);

	useEffect(() => {
		// cmdk 1.1.1 can select its initial item without initializing
		// selectedItemId, leaving the combobox's active descendant unset.
		const timeoutId = window.setTimeout(() => {
			const input = inputRef.current;
			const listId = input?.getAttribute("aria-controls");
			if (!input || !listId) {
				return;
			}

			const selectedItem = document
				.getElementById(listId)
				?.querySelector<HTMLElement>("[cmdk-item][aria-selected='true']");
			if (selectedItem) {
				input.setAttribute("aria-activedescendant", selectedItem.id);
			} else {
				input.removeAttribute("aria-activedescendant");
			}
		});

		return () => window.clearTimeout(timeoutId);
	}, [inputRef, resultSetKey, selectedItemId, selectedValue]);

	return null;
}

function CommandPaletteResult({
	action,
	themeMode,
	onAction,
}: {
	action: PaletteAction;
	themeMode: ThemeMode;
	onAction: (value: string) => void;
}): ReactElement {
	const descriptionId = useId();
	const description = paletteActionDescription(action);
	const shortcut = paletteActionShortcut(action.value, navigator.platform);
	const actionThemeMode = paletteActionThemeMode(action.value);
	const current = action.current || actionThemeMode === themeMode;
	const disabled = Boolean(action.disabled || action.pending || action.disabledReason);

	return (
		<CommandItem
			aria-busy={action.pending || undefined}
			aria-describedby={description ? descriptionId : undefined}
			aria-current={current ? "true" : undefined}
			aria-label={action.label}
			data-checked={current || undefined}
			disabled={disabled}
			value={action.value}
			onSelect={() => {
				if (!disabled) {
					onAction(action.value);
				}
			}}
		>
			{actionThemeMode && <ThemeModeIcon aria-hidden="true" mode={actionThemeMode} />}
			{action.pending && <Spinner aria-hidden="true" data-icon="inline-start" />}
			{action.metadata ? (
				<ItemContent className="min-w-0 flex-row items-center gap-2">
					<ItemTitle className="shrink-0">{action.label}</ItemTitle>
					<ItemDescription id={descriptionId} className="min-w-0 truncate">
						{action.metadata}
					</ItemDescription>
				</ItemContent>
			) : (
				<ItemContent className="min-w-0">
					<ItemTitle>{action.label}</ItemTitle>
					{description && (
						<ItemDescription id={descriptionId} className="line-clamp-1">
							{description}
						</ItemDescription>
					)}
				</ItemContent>
			)}
			{shortcut && <CommandShortcut aria-hidden="true">{shortcut}</CommandShortcut>}
		</CommandItem>
	);
}

function CommandPaletteFooter({ resultCount }: { resultCount: number }): ReactElement {
	return (
		<>
			<Separator />
			<div className="flex min-h-10 flex-wrap items-center justify-between gap-2 px-3 py-2 text-muted-foreground">
				<output aria-live={resultCount === 0 ? "off" : "polite"}>
					{resultCount} {resultCount === 1 ? "result" : "results"}
				</output>
				<p id="command-palette-keyboard-help" className="sr-only">
					Use Up and Down Arrow to navigate results, Enter to run the active command, and Escape to close the command
					palette.
				</p>
			</div>
		</>
	);
}

/**
 * The command palette, rendered while it is open. Its commands are built from
 * the stores here so that nothing outside it re-renders to put it on screen.
 */
export function CommandPalette(): ReactElement | null {
	const buckets = useBuckets();
	const open = useCommandPaletteOpen();
	const query = useCommandPaletteQuery();
	const querySeeded = useCommandPaletteQuerySeeded();
	const selectedRows = useSelectedObjectRows();
	const tab = useRendererActiveTab();
	const importAvailable = useRendererImportAvailable();
	const snapshot = useRendererSnapshot();
	const switchingConnectionId = useSwitchingConnectionId();
	const openingBucket = useOpeningBucket();
	const folderSizeLifecycle = useFolderSizeRequestLifecycle();
	const downloadPending = Boolean(useDownloadAttempt());

	if (!open || !snapshot) {
		return null;
	}

	const actions = buildPaletteActions({
		buckets,
		downloadPending,
		folderSizePrefixRequests: folderSizeLifecycle.folderSizePrefixRequests,
		includeJumpAction: !querySeeded,
		importAvailable,
		openingBucket:
			openingBucket && tab && openingBucket.tabId === tab.id && openingBucket.connectionId === tab.connectionId
				? openingBucket.bucket
				: undefined,
		query,
		selectedRows,
		snapshot,
		switchingConnectionId,
		tab,
	});

	return <CommandPaletteDialog actions={actions} query={query} />;
}

function CommandPaletteDialog({ actions, query }: { actions: PaletteAction[]; query: string }): ReactElement {
	const inputRef = useRef<HTMLInputElement>(null);
	const themeMode = useThemeMode();
	const resultSetKey = JSON.stringify([query, actions.map((action) => action.value)]);
	const groupedActions = PALETTE_ACTION_GROUPS.map((group) => ({
		actions: actions.filter((action) => paletteActionGroup(action.value) === group),
		group,
	})).filter((entry) => entry.actions.length > 0);

	useEffect(() => {
		const activeElement = document.activeElement;
		rememberCommandPaletteReturnFocus(
			activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null,
		);
		const timeoutId = window.setTimeout(() => inputRef.current?.focus());
		return () => window.clearTimeout(timeoutId);
	}, []);

	const closeAndRestoreFocus = (): void => {
		closeCommandPalette();
		window.setTimeout(() => {
			if (document.querySelector("[role='dialog'][data-open], [role='alertdialog'][data-open]")) {
				return;
			}
			restoreCommandPaletteReturnFocus();
		});
	};

	const runAction = (value: string): void => {
		closeAndRestoreFocus();
		void runPaletteAction(value);
	};

	return (
		<CommandDialog
			className="sm:max-w-xl"
			description="Search commands."
			open
			showCloseButton
			title="Command palette"
			onOpenChange={(open) => {
				if (!open) {
					closeAndRestoreFocus();
				}
			}}
		>
			<Command label="Command palette" loop shouldFilter={false} vimBindings={false}>
				<CommandInput
					ref={inputRef}
					aria-describedby="command-palette-keyboard-help"
					placeholder="Type a command or search…"
					value={query}
					onValueChange={setCommandPaletteQuery}
				/>
				<CommandList
					className="scroll-fade max-h-[min(24rem,calc(66vh-6rem))] overscroll-contain scroll-py-2"
					label="Command results"
				>
					<CommandEmpty aria-live="polite" className="p-0">
						<Empty className="min-h-44 border-0 py-8">
							<EmptyHeader>
								<EmptyMedia variant="icon">
									<SearchXIcon />
								</EmptyMedia>
								<EmptyTitle>No commands match “{query}”.</EmptyTitle>
							</EmptyHeader>
						</Empty>
					</CommandEmpty>
					{groupedActions.map((entry, index) => (
						<Fragment key={`${resultSetKey}:${entry.group}`}>
							{index > 0 && <CommandSeparator />}
							<CommandGroup heading={entry.group}>
								{entry.actions.map((action) => (
									<CommandPaletteResult key={action.value} action={action} themeMode={themeMode} onAction={runAction} />
								))}
							</CommandGroup>
						</Fragment>
					))}
				</CommandList>
				<CommandActiveDescendantSync inputRef={inputRef} resultSetKey={resultSetKey} />
				<CommandPaletteFooter resultCount={actions.length} />
			</Command>
		</CommandDialog>
	);
}
