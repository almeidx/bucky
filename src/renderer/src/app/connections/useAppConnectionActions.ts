import type { MouseEvent } from "react";
import type { BucketSummary, ConnectionMetadata } from "../../../../shared/types.js";
import {
	type BucketSelectionOptions,
	chooseBucket,
	openBucketContextMenu,
	openBucketFromAuxClick,
	selectConnection,
} from "../../components/chrome/sidebarNavigation.js";
import { refreshBuckets } from "../buckets/bucketList.js";
import { openManualBucketDialog } from "../buckets/manualBucket.js";
import { type ManualBucketActions, useManualBucketActions } from "../buckets/useManualBucketActions.js";
import {
	openConnectionEditor,
	openNewConnectionDialog,
	saveConnection,
	testConnectionFromEditor,
} from "./connectionEditor.js";
import { importCandidate, loadImportCandidates } from "./connectionImport.js";
import { confirmRemoveConnection } from "./connectionRemoval.js";
import type { ConnectionCommandActions } from "./useConnectionCommandActions.js";
import type { ConnectionEditorActions } from "./useConnectionEditorActions.js";
import type { ConnectionImportActions } from "./useConnectionImportActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface SidebarActions {
	onAddManualBucket: () => void;
	onBucketAuxClick: (bucket: string, event: MouseEvent<HTMLButtonElement>) => void;
	onBucketContextMenu: (bucket: BucketSummary, event: MouseEvent<HTMLButtonElement>) => void;
	onChooseBucket: (bucket: string, options?: BucketSelectionOptions) => void;
	onEditConnection: (connection: ConnectionMetadata) => void;
	onNewConnection: () => void;
	onRefreshBuckets: (connection: ConnectionMetadata) => void;
	onSelectConnection: (connectionId: ConnectionMetadata["id"]) => void;
}

// TRANSITIONAL(untangle): remove with app/controller
export interface AppConnectionActions {
	commandActions: ConnectionCommandActions;
	editorActions: ConnectionEditorActions;
	importActions: ConnectionImportActions;
	manualBucketActions: ManualBucketActions;
	removalActions: { confirmRemoveConnection: typeof confirmRemoveConnection };
	sidebarActions: SidebarActions;
}

const commandActions: ConnectionCommandActions = { openNewConnectionDialog, refreshBuckets };
const editorActions: ConnectionEditorActions = { openConnectionEditor, saveConnection, testConnectionFromEditor };
const importActions: ConnectionImportActions = { importCandidate, loadImportCandidates };
const removalActions: AppConnectionActions["removalActions"] = { confirmRemoveConnection };
const sidebarActions: SidebarActions = {
	onAddManualBucket: () => openManualBucketDialog("sidebar"),
	onBucketAuxClick: openBucketFromAuxClick,
	onBucketContextMenu: openBucketContextMenu,
	onChooseBucket: (bucket, options) => void chooseBucket(bucket, options),
	onEditConnection: openConnectionEditor,
	onNewConnection: openNewConnectionDialog,
	onRefreshBuckets: (connection) => void refreshBuckets(connection),
	onSelectConnection: (connectionId) => void selectConnection(connectionId),
};

// TRANSITIONAL(untangle): remove with app/controller
export function useAppConnectionActions(_options?: unknown): AppConnectionActions {
	return {
		commandActions,
		editorActions,
		importActions,
		manualBucketActions: useManualBucketActions(),
		removalActions,
		sidebarActions,
	};
}
