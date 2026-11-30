import {
	Braces,
	Calculator,
	Copy,
	Download,
	Edit3,
	File,
	Globe,
	KeyRound,
	Link,
	type LucideIcon,
	Plus,
	Tags,
	Trash2,
} from "lucide-react";
import { Fragment, type ReactElement } from "react";
import {
	commandApplies,
	commandBlock,
	type CommandFacts,
	type CommandId,
	commandLabel,
} from "../../../../shared/commands.js";
import { commandFacts, currentCommandContext, runCommand, useCommandContext } from "../../commands/commands.js";
import { closeContextMenu, type ContextMenuState } from "../../state/contextMenuStore.js";
import { captureActiveElement, rememberReturnFocus } from "../dialogs/returnFocus.js";
import { ContextMenuGroup, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut } from "../ui/context-menu.js";
import { Spinner } from "../ui/spinner.js";
import { runContextMenuAction } from "./contextMenuActionRunner.js";
import { ContextMenuFrame } from "./ContextMenuFrame.js";

interface SelectionMenuEntry {
	command: CommandId;
	icon: LucideIcon;
	/**
	 * Listed only when the command applies to the menu's rows. The rest act on
	 * any rows and are listed without asking, which shows while a menu that has
	 * let go of its rows fades out.
	 */
	conditional?: true;
	destructive?: true;
	/**
	 * Runs once the menu has gone. `always`: the overlay it opens must not meet
	 * the menu's modal listeners. `from-trigger`: only a menu opened from a
	 * trigger element waits, so that its close has settled before a dialog opens.
	 */
	deferred?: "always" | "from-trigger";
	/** The dialog it opens hands focus back to where the menu was opened from. */
	returnsFocus?: true;
}

// The commands the selection menu offers; each inner list is one separated group.
const SELECTION_MENU_SECTIONS: readonly (readonly SelectionMenuEntry[])[] = [
	[{ command: "open-folder-in-new-tab", icon: Plus, conditional: true }],
	[
		{ command: "download", icon: Download },
		{ command: "download-options", icon: Download, deferred: "from-trigger" },
		{ command: "move-selection", icon: Edit3, deferred: "from-trigger", returnsFocus: true },
		{ command: "copy-selection", icon: Copy, deferred: "from-trigger", returnsFocus: true },
	],
	[
		{ command: "copy-key", icon: KeyRound },
		{ command: "copy-uri", icon: Link },
		{ command: "copy-public-url", icon: Globe, conditional: true },
	],
	[{ command: "calculate-folder-size", icon: Calculator, conditional: true }],
	[
		{ command: "preview-object", icon: File, conditional: true, deferred: "always" },
		{ command: "edit-tags", icon: Tags, conditional: true, deferred: "from-trigger" },
		{ command: "edit-metadata", icon: Braces, conditional: true, deferred: "from-trigger" },
		{ command: "presign-object", icon: Link, conditional: true, deferred: "from-trigger" },
	],
	[{ command: "delete-selection", icon: Trash2, destructive: true, deferred: "from-trigger" }],
];

interface SelectionMenuItem extends SelectionMenuEntry {
	disabled: boolean;
	disabledReason?: string;
	label: string;
	pending: boolean;
}

/** The menu's groups for the rows `facts` describe, without the groups left empty. */
export function selectionMenuSections(facts: CommandFacts): SelectionMenuItem[][] {
	return SELECTION_MENU_SECTIONS.map((section) =>
		section
			.filter((entry) => !entry.conditional || commandApplies(entry.command, facts))
			.map((entry) => {
				const block = commandBlock(entry.command, facts);
				return {
					...entry,
					disabled: Boolean(block),
					disabledReason: block?.shortReason ?? block?.reason,
					label: commandLabel(entry.command, facts, "short"),
					pending: Boolean(block?.busy),
				};
			}),
	).filter((section) => section.length > 0);
}

/**
 * What choosing `command` does, for the menu it was shown in: the rows and
 * source are the ones the menu captured when it opened, and a menu whose tab
 * has since moved on reports that instead of acting.
 */
export function selectionContextMenuAction(command: CommandId, menu: ContextMenuState | undefined): () => void {
	return () =>
		runContextMenuAction(
			menu,
			({ rows, source }) => void runCommand(command, { ...currentCommandContext(), rows, source }),
		);
}

interface SelectionContextMenuItemsProps {
	dismissBeforeAction?: () => void;
	/** The open menu the items are listed for and act on. */
	menu: ContextMenuState | undefined;
	runAfterDismissal?: (action: () => void, rememberReturnFocus: boolean) => void;
}

export function SelectionContextMenuItems({
	dismissBeforeAction,
	menu,
	runAfterDismissal,
}: SelectionContextMenuItemsProps): ReactElement {
	const sections = selectionMenuSections(
		commandFacts({ ...useCommandContext(), rows: menu?.rows ?? [], source: menu?.source }),
	);
	const run = (item: SelectionMenuItem) => {
		const action = selectionContextMenuAction(item.command, menu);
		const remembersReturnFocus = Boolean(item.returnsFocus);
		dismissBeforeAction?.();
		const runAction = () => {
			if (remembersReturnFocus) {
				rememberReturnFocus("object-operation", captureActiveElement());
			}
			action();
		};
		if (item.deferred === "always" || (runAfterDismissal && item.deferred === "from-trigger")) {
			if (runAfterDismissal) {
				runAfterDismissal(action, remembersReturnFocus);
			} else {
				// Let Base UI release the menu's modal listeners before opening the preview dialog.
				window.setTimeout(runAction, 0);
			}
		} else {
			runAction();
		}
	};
	return (
		<>
			{sections.map((section, sectionIndex) => (
				<Fragment key={sectionIndex}>
					{sectionIndex > 0 && <ContextMenuSeparator />}
					<ContextMenuGroup>
						{section.map((item) => (
							<ContextMenuItem
								key={item.command}
								{...(dismissBeforeAction ? { closeOnClick: false } : {})}
								aria-busy={item.pending || undefined}
								disabled={item.disabled}
								variant={item.destructive ? "destructive" : "default"}
								onClick={() => run(item)}
							>
								{item.pending ? <Spinner aria-hidden="true" /> : <item.icon />}
								{item.label}
								{item.disabledReason && <ContextMenuShortcut>{item.disabledReason}</ContextMenuShortcut>}
							</ContextMenuItem>
						))}
					</ContextMenuGroup>
				</Fragment>
			))}
		</>
	);
}

/** The selection menu opened at a position rather than from a trigger element. */
export function SelectionContextMenu({ contextMenu }: { contextMenu: ContextMenuState }): ReactElement {
	return (
		<ContextMenuFrame ariaLabel="Selection actions" position={contextMenu} onClose={closeContextMenu}>
			<SelectionContextMenuItems dismissBeforeAction={closeContextMenu} menu={contextMenu} />
		</ContextMenuFrame>
	);
}
