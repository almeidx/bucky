import type { MouseEvent } from "react";
import type { BucketSummary, ConnectionMetadata } from "../../../../shared/types.js";
import type { BucketSelectionOptions } from "./sidebarNavigationTypes.js";

export interface SidebarConnectionActions {
	onEditConnection: (connection: ConnectionMetadata) => void;
	onNewConnection: () => void;
	onSelectConnection: (connectionId: ConnectionMetadata["id"]) => void;
}

export interface SidebarBucketActions {
	onAddManualBucket: () => void;
	onBucketAuxClick: (bucket: string, event: MouseEvent<HTMLButtonElement>) => void;
	onBucketContextMenu: (bucket: BucketSummary, event: MouseEvent<HTMLButtonElement>) => void;
	onChooseBucket: (bucket: string, options?: BucketSelectionOptions) => void;
	onRefreshBuckets: (connection: ConnectionMetadata) => void;
}
