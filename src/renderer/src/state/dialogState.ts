import type { estimateLoadAll } from "../../../shared/modelPlans.js";
import type {
  ConflictPolicy,
  DownloadPathLayout,
  DownloadRequest,
  LocalUploadEntry,
  SortColumn,
  SortDirection,
  UploadRequest,
} from "../../../shared/types.js";
import type { ConnectionScopedDialogState } from "./dialogConnectionState.js";
import type { DialogFeedbackState } from "./dialogFeedbackState.js";
import type { ObjectDialogState } from "./dialogObjectState.js";
import type { DialogSource } from "./dialogSources.js";
export type {
  ConnectionDialogState,
  ConnectionScopedDialogState,
  DeleteBucketDialogState,
  ManualBucketDialogState,
  RegionMismatchDialogState,
  RemoveConnectionDialogState,
} from "./dialogConnectionState.js";
export type {
  ConfirmDeleteDialogState,
  CreateObjectDialogState,
  MetadataDialogState,
  MetadataDialogValues,
  ObjectDialogState,
  PresignDialogState,
  RenameDialogState,
  TagsDialogState,
} from "./dialogObjectState.js";
export type { DialogFeedbackState } from "./dialogFeedbackState.js";

export type EmptyDialogState = { kind: "none" };

export type DialogState =
  | EmptyDialogState
  | ConnectionScopedDialogState
  | ObjectDialogState
  | TransferDialogState
  | LoadDialogState;

export type DialogStateUpdater = DialogState | ((current: DialogState) => DialogState);

export const INITIAL_DIALOG_STATE: DialogState = { kind: "none" };

export type LoadAllDialogState = DialogFeedbackState & {
  kind: "load-all";
  source: DialogSource;
  reason: "filter" | "manual" | "sort";
  estimate: ReturnType<typeof estimateLoadAll>;
  filterText: string;
  loadedCount: number;
  sort?: { column: SortColumn; direction: SortDirection };
};

export type RowCeilingDialogState = DialogFeedbackState & {
  kind: "row-ceiling";
  loadedCount: number;
  ceiling: number;
  nextCeiling: number;
};

export type LoadDialogState = LoadAllDialogState | RowCeilingDialogState;

export type DownloadDialogState = DialogFeedbackState & {
  kind: "download";
  keys: string[];
  prefixes: string[];
  source: DialogSource;
  destination: string;
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>;
  pathLayout: DownloadPathLayout;
  conflictPolicy: Exclude<ConflictPolicy, "ask" | "cancel">;
  rememberDefault: boolean;
  alwaysAsk: boolean;
};

export type UploadDialogState = DialogFeedbackState & {
  kind: "upload";
  entries: LocalUploadEntry[];
  source: DialogSource;
  prefix: string;
  conflictPolicy: UploadRequest["conflictPolicy"];
};

export type TransferDialogState = DownloadDialogState | UploadDialogState;
