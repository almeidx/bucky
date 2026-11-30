import type { ConnectionMetadata } from "../../../../shared/types.js";
import { openManualBucketDialog } from "../../app/buckets/manualBucket.js";
import { chooseBucket, openBucketContextMenu, openBucketFromAuxClick, selectConnection } from "./sidebarNavigation.js";
import type { SidebarBucketActions, SidebarConnectionActions } from "./sidebarTypes.js";

interface SidebarActionsOptions {
	connectionCommandActions: {
		openNewConnectionDialog: () => void;
		refreshBuckets: (connection: ConnectionMetadata) => Promise<void>;
	};
	connectionEditorActions: {
		openConnectionEditor: (connection: ConnectionMetadata) => void;
	};
}

// TRANSITIONAL(untangle): remove with app/controller
export interface SidebarActions extends SidebarBucketActions, SidebarConnectionActions {}

// TRANSITIONAL(untangle): remove with app/controller
export function useSidebarActions({
	connectionCommandActions,
	connectionEditorActions,
}: SidebarActionsOptions): SidebarActions {
	return {
		onAddManualBucket: () => openManualBucketDialog("sidebar"),
		onBucketAuxClick: openBucketFromAuxClick,
		onBucketContextMenu: openBucketContextMenu,
		onChooseBucket(bucket, options): void {
			void chooseBucket(bucket, options);
		},
		onEditConnection: connectionEditorActions.openConnectionEditor,
		onNewConnection: connectionCommandActions.openNewConnectionDialog,
		onRefreshBuckets(connection): void {
			void connectionCommandActions.refreshBuckets(connection);
		},
		onSelectConnection(connectionId): void {
			void selectConnection(connectionId);
		},
	};
}
