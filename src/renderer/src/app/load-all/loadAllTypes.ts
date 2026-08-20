import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  NormalizedError,
  SortColumn,
  SortDirection,
} from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";

export type LoadAllReason = Extract<DialogState, { kind: "load-all" }>["reason"];
export type LoadAllSort = { column: SortColumn; direction: SortDirection };

export interface LoadAllActions {
  cancelLoadAllRows(): void;
  confirmLoadAll(): Promise<void>;
  requestLoadAll(reason?: LoadAllReason, sort?: LoadAllSort): void;
}

export interface LoadAllRunnerDependencies {
  api: Pick<BuckyApi, "listPrefix">;
  latestPage(): ObjectPageState;
  loadAllRequests: {
    beginLoadAllRequest(rowsLoaded: number): LoadAllCancelState;
    cancelLoadAllRequest(): LoadAllCancelState | undefined;
    finishLoadAllRequest(cancelState: LoadAllCancelState): void;
    isCurrentLoadAllRequest(cancelState: LoadAllCancelState): boolean;
    nextLoadAllPageRequestId(): string;
    setLoadAllPageRequest(
      cancelState: LoadAllCancelState,
      requestId: string,
      rowsLoaded: number,
    ): void;
  };
  isRowSoftCeilingReached(loadedCount: number, isTruncated: boolean): boolean;
  latestActiveTab(): BrowseTabState | undefined;
  openRowSoftCeilingDialog(loadedCount: number): void;
  setObjectPage(update: ObjectPageUpdater): void;
  updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void;
}
