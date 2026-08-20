import type { BrowseTabState, ConnectionMetadata } from "../../../../shared/types.js";
import { connectionDialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { BucketListActions } from "../buckets/useBucketListActions.js";

interface ConnectionCommandActionsOptions {
  latestActiveTab(): BrowseTabState | undefined;
  loadBuckets: BucketListActions["loadBuckets"];
  setDialog(update: DialogStateUpdater): void;
}

export interface ConnectionCommandActions {
  openNewConnectionDialog(): void;
  refreshBuckets(connection: ConnectionMetadata): Promise<void>;
}

export function useConnectionCommandActions({
  latestActiveTab,
  loadBuckets,
  setDialog,
}: ConnectionCommandActionsOptions): ConnectionCommandActions {
  function openNewConnectionDialog(): void {
    setDialog({ kind: "connection" });
  }

  async function refreshBuckets(connection: ConnectionMetadata): Promise<void> {
    await loadBuckets(connection.id, {
      preserveOnError: true,
      source: connectionDialogSourceFromTab(latestActiveTab()),
    });
  }

  return {
    openNewConnectionDialog,
    refreshBuckets,
  };
}
