import type { ConnectionScopedDialogState } from "./dialogConnectionState.js";
import type { LoadDialogState } from "./dialogLoadState.js";
import type { ObjectDialogState } from "./dialogObjectState.js";
import type { TransferDialogState } from "./dialogTransferState.js";

export type {
  ConnectionDialogState,
  ConnectionScopedDialogState,
  DeleteBucketDialogState,
  ManualBucketDialogState,
  RegionMismatchDialogState,
  RemoveConnectionDialogState,
} from "./dialogConnectionState.js";
export type {
  LoadAllDialogState,
  LoadDialogState,
  RowCeilingDialogState,
} from "./dialogLoadState.js";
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
export type {
  DownloadDialogState,
  TransferDialogState,
  UploadDialogState,
} from "./dialogTransferState.js";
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
