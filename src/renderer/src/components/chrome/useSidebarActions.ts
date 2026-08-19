import type { ConnectionCommandActions } from "../../app/connections/useConnectionCommandActions.js";
import type { ConnectionEditorActions } from "../../app/connections/useConnectionEditorActions.js";
import type { ManualBucketActions } from "../../app/buckets/useManualBucketActions.js";
import type { SidebarBucketActions, SidebarConnectionActions } from "./sidebarTypes.js";
import type { SidebarNavigationActions } from "./useSidebarNavigationActions.js";

interface SidebarActionsOptions {
  connectionCommandActions: ConnectionCommandActions;
  connectionEditorActions: Pick<ConnectionEditorActions, "openConnectionEditor">;
  manualBucketActions: Pick<ManualBucketActions, "openManualBucketDialog">;
  sidebarNavigationActions: Pick<
    SidebarNavigationActions,
    "chooseBucket" | "openBucketContextMenu" | "openBucketFromAuxClick" | "selectConnection"
  >;
}

export interface SidebarActions extends SidebarBucketActions, SidebarConnectionActions {}

export function useSidebarActions({
  connectionCommandActions,
  connectionEditorActions,
  manualBucketActions,
  sidebarNavigationActions,
}: SidebarActionsOptions): SidebarActions {
  return {
    onAddManualBucket: () => manualBucketActions.openManualBucketDialog("sidebar"),
    onBucketAuxClick(bucket, event): void {
      sidebarNavigationActions.openBucketFromAuxClick(bucket, event);
    },
    onBucketContextMenu(bucket, event): void {
      sidebarNavigationActions.openBucketContextMenu(bucket, event);
    },
    onChooseBucket(bucket, options): void {
      void sidebarNavigationActions.chooseBucket(bucket, options);
    },
    onEditConnection: connectionEditorActions.openConnectionEditor,
    onNewConnection: connectionCommandActions.openNewConnectionDialog,
    onRefreshBuckets(connection): void {
      void connectionCommandActions.refreshBuckets(connection);
    },
    onSelectConnection(connectionId): void {
      void sidebarNavigationActions.selectConnection(connectionId);
    },
  };
}
