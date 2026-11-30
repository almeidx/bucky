import { FilePlus2, FolderPlus } from "lucide-react";
import { createContext, type ReactElement, type ReactNode, useContext } from "react";
import type { CreateObjectKind } from "../../../../shared/types.js";
import {
	closeWorkspaceContextMenu,
	useContextMenuState,
	type WorkspaceContextMenuState,
} from "../../state/contextMenuStore.js";
import { openCreateObjectDialog } from "../browser/object-actions/create/objectCreation.js";
import { ContextMenuGroup, ContextMenuItem } from "../ui/context-menu.js";
import { BucketContextMenu } from "./BucketContextMenu.js";
import { ContextMenuFrame } from "./ContextMenuFrame.js";
import { SelectionContextMenu } from "./SelectionContextMenu.js";

const AppContextMenuLayerContext = createContext(false);

/** Whether the caller renders under an `AppContextMenuLayer`. Triggers outside one render without a menu. */
export function useInAppContextMenuLayer(): boolean {
	return useContext(AppContextMenuLayerContext);
}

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
	const runAfterDismissal = (kind: CreateObjectKind): void => {
		closeWorkspaceContextMenu();
		window.setTimeout(() => openCreateObjectDialog(kind, contextMenu.source), 0);
	};

	return (
		<ContextMenuFrame ariaLabel="Empty file list actions" position={contextMenu} onClose={closeWorkspaceContextMenu}>
			<ContextMenuGroup>
				<ContextMenuItem closeOnClick={false} onClick={() => runAfterDismissal("folder")}>
					<FolderPlus />
					New Folder
				</ContextMenuItem>
				<ContextMenuItem closeOnClick={false} onClick={() => runAfterDismissal("text-file")}>
					<FilePlus2 />
					New Text File
				</ContextMenuItem>
			</ContextMenuGroup>
		</ContextMenuFrame>
	);
}
