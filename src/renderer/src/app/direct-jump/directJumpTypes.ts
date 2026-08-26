import type { BuckyApi } from "../../../../preload/api.js";
import type {
  AppState,
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  NormalizedError,
  PreviewResult,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "../../state/dialogSources.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { OptionalOpeningBucketUpdater } from "../../state/appUiStore.js";

export interface DirectJumpRetryOptions {
  feedbackTarget?: "field" | "page";
  regionAdoptionAttempted?: boolean;
}

export interface DirectJumpActions {
  jumpPath(path: string, options?: DirectJumpRetryOptions): Promise<void>;
  jumpPathFromTab(
    tab: BrowseTabState,
    path: string,
    options?: DirectJumpRetryOptions,
  ): Promise<void>;
}

export interface DirectJumpRunnerDependencies {
  api: Pick<BuckyApi, "directJump" | "updateTab">;
  applyTabState(state: AppState): void;
  cleanupActions: {
    clearInspectorDetails(): void;
  };
  directJumpRequests: {
    beginDirectJumpRequest(): number;
    isCurrentDirectJumpRequest(requestId: number): boolean;
  };
  focusActions: {
    setFocusedRowId(rowId: string | undefined): void;
    setNavigationRowId(rowId: string | undefined): void;
  };
  isRowSoftCeilingReached(loadedCount: number, isTruncated: boolean): boolean;
  latestActiveTab(): BrowseTabState | undefined;
  loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status?: BucketSummary["status"],
    options?: { showErrorNotice?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  loadObjectDetailsForLocation(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags?: boolean,
    expectedSource?: DialogSource,
  ): Promise<unknown>;
  openRowSoftCeilingDialog(loadedCount: number): void;
  promptForRegionAdoption(
    error: unknown,
    retryTab: BrowseTabState,
    options?: {
      bucket?: string;
      feedbackTarget?: "field" | "page";
      retryPath?: string;
      regionAdoptionAttempted?: boolean;
    },
  ): boolean;
  setObjectPage(update: ObjectPageUpdater): void;
  setOpeningBucket(update: OptionalOpeningBucketUpdater): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void;
}
