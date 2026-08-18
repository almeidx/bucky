import type { BuckyApi } from "../../../../preload/api.js";
import type {
  AppState,
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  OperationReport,
  RendererSnapshot,
  TransferItem,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import type { PageListRequestOptions } from "../request-guards/requestGuardTypes.js";

export type ReportsUpdater =
  | OperationReport[]
  | ((current: OperationReport[]) => OperationReport[]);

export type StartupSnapshotApi = Pick<
  BuckyApi,
  | "listPrefix"
  | "onReportsChanged"
  | "onSnapshotChanged"
  | "onTransfersChanged"
  | "snapshot"
  | "updateTab"
>;

export interface StartupPageListRequests {
  beginPageListRequest(
    kind: PageListCancelState["kind"],
    options?: PageListRequestOptions,
  ): PageListCancelState;
  finishPageListRequest(cancelState: PageListCancelState): void;
  isCurrentPageListRequest(cancelState: PageListCancelState): boolean;
}

export interface StartupSnapshotActionsOptions {
  api: StartupSnapshotApi;
  applySnapshot(next: RendererSnapshot): void;
  applyTabState(state: AppState): void;
  isAppMounted(): boolean;
  isRowSoftCeilingReached(loadedCount: number, isTruncated: boolean, ceiling?: number): boolean;
  latestActiveTab(): BrowseTabState | undefined;
  loadBuckets(
    connectionId: ConnectionId,
    options?: { preserveOnError?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status?: BucketSummary["status"],
    options?: { showErrorNotice?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  openRowSoftCeilingDialog(loadedCount: number, ceiling?: number): void;
  pageListRequests: StartupPageListRequests;
  setCanceledPageList(cancelState: PageListCancelState): void;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
  setReports(update: ReportsUpdater): void;
  setStartupError(update: string | undefined): void;
  setTransfers(update: TransferItem[]): void;
}

export interface StartupPrefixLoader {
  loadStartupPrefix(active: BrowseTabState, next: RendererSnapshot): void;
}
