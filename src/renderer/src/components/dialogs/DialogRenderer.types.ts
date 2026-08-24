import type { ConnectionMetadata, ImportCandidate } from "../../../../shared/types.js";
import type { ConnectionFormValues } from "../connections/connectionFormTypes.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";

export type ActiveDialogState = Exclude<DialogState, { kind: "none" }>;
export type ConfirmationDialogState = Extract<
  ActiveDialogState,
  {
    kind:
      | "confirm-delete"
      | "confirm-delete-bucket"
      | "confirm-remove-connection"
      | "region-mismatch";
  }
>;
export type StandardDialogState = Exclude<ActiveDialogState, ConfirmationDialogState>;

export interface DialogRendererProps {
  importUnavailableMessage: string;
  setDialog(value: DialogStateUpdater): void;
  saveConnection(values: ConnectionFormValues): Promise<void>;
  confirmDelete(): Promise<void>;
  confirmCreateObject(): Promise<void>;
  confirmRename(): Promise<void>;
  confirmTags(): Promise<void>;
  confirmMetadata(): Promise<void>;
  confirmPresign(): Promise<void>;
  copyPresignedUrl(url: string): void;
  chooseDownloadFileDestination(): Promise<void>;
  chooseDownloadDestination(): Promise<void>;
  confirmDownload(): Promise<void>;
  confirmUpload(): Promise<void>;
  confirmLoadAll(): Promise<void>;
  confirmRowSoftCeiling(): Promise<void>;
  confirmRegionAdoption(): Promise<void>;
  confirmRemoveConnection(): Promise<void>;
  confirmDeleteBucket(): Promise<void>;
  importCandidate(
    candidate: ImportCandidate,
    acceptedHttpWarning?: boolean,
    acceptPlaintextStorage?: boolean,
  ): Promise<void>;
  loadImportCandidates(): Promise<void>;
  saveManualBucket(openAfterSave?: boolean): Promise<void>;
  testConnection(connection?: ConnectionMetadata): Promise<void>;
}

export interface DialogRendererContentProps extends DialogRendererProps {
  connectionRemovalSource?: ConnectionSelectionSource;
  importAvailable: boolean;
  importAwsReadable: boolean;
  importRcloneReadable: boolean;
}

export type ConnectionDialogContentProps = Pick<
  DialogRendererContentProps,
  | "connectionRemovalSource"
  | "confirmDeleteBucket"
  | "confirmRegionAdoption"
  | "confirmRemoveConnection"
  | "importAvailable"
  | "importAwsReadable"
  | "importCandidate"
  | "importUnavailableMessage"
  | "importRcloneReadable"
  | "loadImportCandidates"
  | "saveConnection"
  | "saveManualBucket"
  | "setDialog"
  | "testConnection"
>;

export type ObjectDialogContentProps = Pick<
  DialogRendererContentProps,
  | "confirmDelete"
  | "confirmCreateObject"
  | "confirmMetadata"
  | "confirmPresign"
  | "confirmRename"
  | "confirmTags"
  | "copyPresignedUrl"
  | "setDialog"
>;

export type TransferDialogContentProps = Pick<
  DialogRendererContentProps,
  | "chooseDownloadDestination"
  | "chooseDownloadFileDestination"
  | "confirmDownload"
  | "confirmUpload"
  | "setDialog"
>;

export type LoadDialogContentProps = Pick<
  DialogRendererContentProps,
  "confirmLoadAll" | "confirmRowSoftCeiling" | "setDialog"
>;
