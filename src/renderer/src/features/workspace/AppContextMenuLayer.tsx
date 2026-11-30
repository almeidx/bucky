import { FilePlus2, FolderPlus } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { type CommandId, commandLabel } from "../../../../shared/commands.js";
import { commandFacts, currentCommandContext, useCommandContext } from "../../app/commandContext.js";
import { ContextMenuGroup, ContextMenuItem } from "../../components/ui/context-menu.js";
import {
	closeWorkspaceContextMenu,
	useContextMenuState,
	type WorkspaceContextMenuState,
} from "../../state/contextMenuStore.js";
import { BucketContextMenu } from "../buckets/context-menu/BucketContextMenu.js";
import { runCommand } from "../commands/commands.js";
import { ContextMenuFrame } from "../context-menu/ContextMenuFrame.js";
import { AppContextMenuLayerContext } from "../context-menu/contextMenuLayerContext.js";
import { SelectionContextMenu } from "../selection/SelectionContextMenu.js";

export function AppContextMenuLayer({ children }: { children?: ReactNode }): ReactElement {
	const { bucketContextMenu, contextMenu, workspaceContextMenu } = useContextMenuState();

	return (
		<AppContextMenuLayerContext.Provider value>
			{children}
			{contextMenu && !contextMenu.triggerId && <SelectionContextMenu contextMenu={contextMenu} />}
			{bucketContextMenu && !bucketContextMenu.triggerId && <BucketContextMenu bucketContextMenu={bucketContextMenu} />}
			{workspaceContextMenu && <WorkspaceContextMenu contextMenu={workspaceContextMenu} />}
		</AppContextMenuLayerContext.Provider>
	);
}

function WorkspaceContextMenu({ contextMenu }: { contextMenu: WorkspaceContextMenuState }): ReactElement {
	const facts = commandFacts(useCommandContext());
	const runAfterDismissal = (command: CommandId): void => {
		closeWorkspaceContextMenu();
		window.setTimeout(() => void runCommand(command, { ...currentCommandContext(), source: contextMenu.source }), 0);
	};

	return (
		<ContextMenuFrame ariaLabel="Empty file list actions" position={contextMenu} onClose={closeWorkspaceContextMenu}>
			<ContextMenuGroup>
				<ContextMenuItem closeOnClick={false} onClick={() => runAfterDismissal("new-folder")}>
					<FolderPlus />
					{commandLabel("new-folder", facts)}
				</ContextMenuItem>
				<ContextMenuItem closeOnClick={false} onClick={() => runAfterDismissal("new-text-file")}>
					<FilePlus2 />
					{commandLabel("new-text-file", facts)}
				</ContextMenuItem>
			</ContextMenuGroup>
		</ContextMenuFrame>
	);
}
