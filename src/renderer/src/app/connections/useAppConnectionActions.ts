import { type SidebarActions, useSidebarActions } from "../../components/chrome/useSidebarActions.js";
import type { SidebarNavigationActions } from "../../components/chrome/useSidebarNavigationActions.js";
import { type ManualBucketActions, useManualBucketActions } from "../buckets/useManualBucketActions.js";
import {
	openConnectionEditor,
	openNewConnectionDialog,
	refreshBuckets,
	saveConnection,
	testConnectionFromEditor,
} from "./connectionEditor.js";
import { importCandidate, loadImportCandidates } from "./connectionImport.js";
import { confirmRemoveConnection } from "./connectionRemoval.js";
import type { ConnectionCommandActions } from "./useConnectionCommandActions.js";
import type { ConnectionEditorActions } from "./useConnectionEditorActions.js";
import type { ConnectionImportActions } from "./useConnectionImportActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface AppConnectionActions {
	commandActions: ConnectionCommandActions;
	editorActions: ConnectionEditorActions;
	importActions: ConnectionImportActions;
	manualBucketActions: ManualBucketActions;
	removalActions: { confirmRemoveConnection: () => Promise<void> };
	sidebarActions: SidebarActions;
}

const commandActions: ConnectionCommandActions = { openNewConnectionDialog, refreshBuckets };
const editorActions: ConnectionEditorActions = { openConnectionEditor, saveConnection, testConnectionFromEditor };
const importActions: ConnectionImportActions = { importCandidate, loadImportCandidates };

// TRANSITIONAL(untangle): remove with app/controller
export function useAppConnectionActions({
	sidebarNavigationActions,
}: {
	sidebarNavigationActions: SidebarNavigationActions;
}): AppConnectionActions {
	const manualBucketActions = useManualBucketActions({ chooseBucket: sidebarNavigationActions.chooseBucket });

	return {
		commandActions,
		editorActions,
		importActions,
		manualBucketActions,
		removalActions: {
			confirmRemoveConnection: () => confirmRemoveConnection(sidebarNavigationActions.selectConnection),
		},
		sidebarActions: useSidebarActions({
			connectionCommandActions: commandActions,
			connectionEditorActions: editorActions,
		}),
	};
}
