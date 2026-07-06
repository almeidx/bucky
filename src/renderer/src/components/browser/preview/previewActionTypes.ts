import type { BuckyApi } from "../../../../../preload/api.js";
import type { PreviewRequestState } from "../../../state/requestLifecycleStore.js";

export interface PreviewCancelState {
  requestId: string;
  key: string;
  canceled: boolean;
}

export interface PreviewRequests {
  nextPreviewRequestId(): string;
}

export type PreviewRequestUpdater =
  | PreviewRequestState
  | undefined
  | ((current: PreviewRequestState | undefined) => PreviewRequestState | undefined);

export type PreviewApi = Pick<BuckyApi, "cancelPreviewRequest" | "preview">;
