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
import type { BucketMenuOpeners } from "./bucketContextMenuModel.js";
import { ContextMenuFrame } from "./ContextMenuFrame.js";
import { SelectionContextMenu } from "./SelectionContextMenu.js";

// What the shell decides for the menus under it: it dismisses its overlay
// navigation before a bucket opens in a new tab. Triggers outside a layer
// render without a menu.
interface AppContextMenuLayerValue {
	openBucketInNewTab: BucketMenuOpeners["openInNewTab"];
}

export interface AppContextMenuLayerProps extends AppContextMenuLayerValue {
	children?: ReactNode;
}

const AppContextMenuLayerContext = createContext<AppContextMenuLayerValue | undefined>(undefined);

export function useOptionalAppContextMenuLayer(): AppContextMenuLayerValue | undefined {
	return useContext(AppContextMenuLayerContext);
}

export function useAppContextMenuLayer(): AppContextMenuLayerValue {
	const value = useOptionalAppContextMenuLayer();
	if (!value) {
		throw new Error("useAppContextMenuLayer must be used within AppContextMenuLayer");
	}
	return value;
}

export function AppContextMenuLayer({ children, openBucketInNewTab }: AppContextMenuLayerProps): ReactElement {
	const { bucketContextMenu, contextMenu, workspaceContextMenu } = useContextMenuState();

	return (
		<AppContextMenuLayerContext.Provider value={{ openBucketInNewTab }}>
			{children}
			{contextMenu && !contextMenu.triggerId && <SelectionContextMenu contextMenu={contextMenu} />}
			{bucketContextMenu && !bucketContextMenu.triggerId && (
				<BucketContextMenu bucketContextMenu={bucketContextMenu} openInNewTab={openBucketInNewTab} />
			)}
			{workspaceContextMenu && <WorkspaceContextMenu contextMenu={workspaceContextMenu} />}
		</AppContextMenuLayerContext.Provider>
	);
}

export function WorkspaceContextMenu({ contextMenu }: { contextMenu: WorkspaceContextMenuState }): ReactElement {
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
