import { Fragment, type ReactElement } from "react";
import { closeContextMenu, type ContextMenuState } from "../../state/contextMenuStore.js";
import { useDownloadAttempt, useFolderSizeRequestLifecycle } from "../../state/requestLifecycleStore.js";
import { captureActiveElement, rememberObjectOperationReturnFocus } from "../dialogs/dialogReturnFocus.js";
import { ContextMenuGroup, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut } from "../ui/context-menu.js";
import { Spinner } from "../ui/spinner.js";
import { ContextMenuFrame } from "./ContextMenuFrame.js";
import { SelectionContextMenuItemIcon } from "./SelectionContextMenuItemIcon.js";
import {
	buildSelectionContextMenuModel,
	selectionContextMenuAction,
	type SelectionContextMenuItem,
} from "./selectionContextMenuModel.js";

interface SelectionContextMenuItemsProps {
	dismissBeforeAction?: () => void;
	/** The open menu the items are listed for and act on; without one there is no selection to list. */
	menu: ContextMenuState | undefined;
	runAfterDismissal?: (action: () => void, rememberReturnFocus: boolean) => void;
}

export function SelectionContextMenuItems({
	dismissBeforeAction,
	menu,
	runAfterDismissal,
}: SelectionContextMenuItemsProps): ReactElement {
	const source = menu?.source;
	const requestLifecycle = useFolderSizeRequestLifecycle();
	const downloadPending = Boolean(useDownloadAttempt());
	const model = buildSelectionContextMenuModel(menu?.rows ?? [], {
		bucket: source?.bucket,
		downloadPending,
		prefixRequests: requestLifecycle.folderSizePrefixRequests,
		source,
	});
	const run = (action: () => void, afterDismissal = false, rememberReturnFocus = false) => {
		dismissBeforeAction?.();
		const runAction = () => {
			if (rememberReturnFocus) {
				rememberObjectOperationReturnFocus(captureActiveElement());
			}
			action();
		};
		if (afterDismissal) {
			if (runAfterDismissal) {
				runAfterDismissal(action, rememberReturnFocus);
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
			{model.sections.map((section, sectionIndex) => (
				<Fragment key={sectionIndex}>
					{sectionIndex > 0 && <ContextMenuSeparator />}
					<ContextMenuGroup>
						{section.map((item) => (
							<ContextMenuItem
								key={item.id}
								{...(dismissBeforeAction ? { closeOnClick: false } : {})}
								aria-busy={item.pending || undefined}
								disabled={Boolean(item.disabled || item.disabledReason)}
								variant={item.id === "delete" ? "destructive" : "default"}
								onClick={() =>
									run(
										selectionContextMenuAction(item, menu),
										item.id === "preview" || (Boolean(runAfterDismissal) && selectionActionOpensOverlay(item.id)),
										item.id === "copy-remote" || item.id === "rename",
									)
								}
							>
								{item.pending ? <Spinner aria-hidden="true" /> : <SelectionContextMenuItemIcon item={item} />}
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

function selectionActionOpensOverlay(itemId: SelectionContextMenuItem["id"]): boolean {
	return (
		itemId === "copy-remote" ||
		itemId === "delete" ||
		itemId === "download-options" ||
		itemId === "metadata" ||
		itemId === "presign" ||
		itemId === "rename" ||
		itemId === "tags"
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
