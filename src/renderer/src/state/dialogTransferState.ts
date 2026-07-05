import type { ConflictPolicy, DownloadRequest, UploadRequest } from "../../../shared/types.js";
import type { DialogSource } from "./dialogSources.js";

export type DownloadDialogState = {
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

export type UploadDialogState = {
  kind: "upload";
  paths: string[];
  source: DialogSource;
  prefix: string;
  conflictPolicy: UploadRequest["conflictPolicy"];
};

export type TransferDialogState = DownloadDialogState | UploadDialogState;
