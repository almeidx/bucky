import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ManualBucketDialogOrigin } from "../../state/dialogConnectionState.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type { ManualBucketDialogOrigin } from "../../state/dialogConnectionState.js";

export type ManualBucketApi = Pick<BuckyApi, "updateConnection">;

export interface ManualBucketActions {
  openManualBucketDialog(origin?: ManualBucketDialogOrigin): void;
  saveManualBucket(openAfterSave?: boolean): Promise<void>;
}

export interface ManualBucketActionRunnerOptions {
  latestActiveTab(): BrowseTabState | undefined;
  api: ManualBucketApi;
  latestDialog(): DialogState;
  applyConfigSnapshot(next: RendererSnapshot): void;
  chooseBucket(bucket: string): Promise<void>;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status?: BucketSummary["status"],
    options?: { showErrorNotice?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  setBucketListNotice(update: BucketListNotice | undefined): void;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}
