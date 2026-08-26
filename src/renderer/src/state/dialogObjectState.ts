import type { deleteConfirmationPlan } from "../../../shared/modelPlans.js";
import type {
  CreateObjectKind,
  DeleteVersioningStatus,
  ObjectRow,
  PresignResult,
  RemoteCopyMode,
  RemoteConflictPolicy,
} from "../../../shared/types.js";
import type { DialogSource } from "./dialogSources.js";
import type { DialogFeedbackState } from "./dialogFeedbackState.js";

export interface MetadataDialogValues {
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  userMetadata: Record<string, string>;
}

export type CreateObjectDialogState = DialogFeedbackState & {
  kind: "create-object";
  objectKind: CreateObjectKind;
  name: string;
  source: DialogSource;
};

export type ConfirmDeleteDialogState = DialogFeedbackState & {
  kind: "confirm-delete";
  attemptId: number;
  keys: string[];
  prefixes: string[];
  rows: ObjectRow[];
  source: DialogSource;
  plan: ReturnType<typeof deleteConfirmationPlan>;
  typed: string;
  versioningStatus: DeleteVersioningStatus;
};

export type RenameDialogState = DialogFeedbackState & {
  kind: "rename";
  attemptId: number;
  rows: ObjectRow[];
  source: DialogSource;
  operation: RemoteCopyMode;
  destinationBucket: string;
  destinationPrefix: string;
  remoteConflictPolicy: RemoteConflictPolicy;
  singleObjectName?: string;
  typed: string;
  typedTarget?: "bucket" | "prefix";
  typedValue?: string;
  requestRevision?: string;
};

export type TagsDialogState = DialogFeedbackState & {
  kind: "tags";
  source: DialogSource;
  key: string;
  tags: string;
  original: Record<string, string>;
};

export type MetadataDialogState = DialogFeedbackState & {
  kind: "metadata";
  source: DialogSource;
  key: string;
  contentType: string;
  contentDisposition: string;
  contentEncoding: string;
  cacheControl: string;
  userMetadata: string;
  storageClass?: string;
  original: MetadataDialogValues;
};

export type PresignDialogState = DialogFeedbackState & {
  kind: "presign";
  source: DialogSource;
  key: string;
  expires: number;
  filename: string;
  requestRevision?: number;
  result?: PresignResult;
};

export type ObjectDialogState =
  | CreateObjectDialogState
  | ConfirmDeleteDialogState
  | RenameDialogState
  | TagsDialogState
  | MetadataDialogState
  | PresignDialogState;
