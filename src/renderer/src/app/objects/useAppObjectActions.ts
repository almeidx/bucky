import { useInspectorPanelActions } from "../../components/browser/details/useInspectorPanelActions.js";
import {
	confirmCreateObject,
	openCreateObjectDialog,
} from "../../components/browser/object-actions/create/objectCreation.js";
import { confirmDelete, requestDelete } from "../../components/browser/object-actions/delete/objectDelete.js";
import { confirmMetadata, confirmPresign, confirmTags } from "../../components/dialogs/objectDetailSubmit.js";
import { confirmRename, openRenameDialog } from "../../components/dialogs/objectRename.js";
import type { AppObjectActions } from "./appObjectActionTypes.js";
import { calculateFolderSize } from "./folderSize.js";

// TRANSITIONAL(untangle): remove with app/controller
export function useAppObjectActions(_options?: unknown): AppObjectActions {
	return {
		inspectorPanelActions: useInspectorPanelActions(),
		confirmCreateObject,
		confirmDelete,
		confirmMetadata,
		confirmPresign,
		confirmRename,
		confirmTags,
		openRenameDialog,
		openCreateObjectDialog,
		calculateFolderSize,
		requestDelete,
	};
}
