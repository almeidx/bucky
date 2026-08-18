import type {
  ConflictPolicy,
  DownloadRequest,
  LocalUploadEntry,
  UploadRequest,
} from "../../../shared/types.js";
import type { DialogSource } from "./dialogSources.js";
import type { DialogFeedbackState } from "./dialogFeedbackState.js";

export type DownloadDialogState = DialogFeedbackState & {
  kind: "download";
  keys: string[];
  prefixes: string[];
  source: DialogSource;
  destination: string;
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>;
  conflictPolicy: Exclude<ConflictPolicy, "ask">;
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
