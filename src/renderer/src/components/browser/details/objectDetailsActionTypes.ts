import type { BuckyApi } from "../../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  HeadObjectDetails,
  NormalizedError,
  PreviewResult,
} from "../../../../../shared/types.js";
import type { DialogStateUpdater } from "../../../state/dialogStore.js";
import type {
  ObjectDetailsUpdater,
  ObjectPreviewTarget,
} from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import type { ObjectDetailsLoadRequests } from "./objectDetailsLoadActions.js";
import type { PreviewApi, PreviewRequestUpdater } from "../preview/previewActionTypes.js";

export type ObjectDetailsApi = Pick<BuckyApi, "headObject"> & PreviewApi;

export interface ObjectDetailsRequests extends ObjectDetailsLoadRequests {
  nextPreviewRequestId(): string;
}

export interface ObjectDetailsActionsOptions {
  api: ObjectDetailsApi;
  latestActiveTab(): BrowseTabState | undefined;
  objectDetailsRequests: ObjectDetailsRequests;
  setDialog(update: DialogStateUpdater): void;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  setObjectDetailsRequest(update: RequestUpdater<ObjectDetailsRequestState>): void;
  setObjectPage(update: ObjectPageUpdater): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setPreviewTarget(update: ObjectDetailsUpdater<ObjectPreviewTarget>): void;
  setPreviewRequest(update: PreviewRequestUpdater): void;
  updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void;
}

export interface ObjectDetailsActions {
  cancelPreview(): void;
  clearDeletedPreviewState(keys: ReadonlySet<string>, prefixes: readonly string[]): void;
  closePreviewOverlay(): void;
  loadInspector(key: string, includeTags?: boolean): Promise<void>;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
  openMetadataDialog(key: string): Promise<void>;
  openPresignDialog(key: string): Promise<void>;
  openTagsDialog(key: string): Promise<void>;
  previewObject(key: string): Promise<void>;
  renamePreviewKey(sourceKey: string, destinationKey: string): void;
}
