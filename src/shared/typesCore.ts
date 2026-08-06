export type Brand<TName extends string> = string & { readonly __brand: TName };

export type ConnectionId = Brand<"ConnectionId">;
export type BucketName = Brand<"BucketName">;
export type TabId = Brand<"TabId">;
export type TransferId = Brand<"TransferId">;
export type OperationId = Brand<"OperationId">;

export type ProviderTemplateId =
  | "aws-s3"
  | "cloudflare-r2"
  | "minio"
  | "backblaze-b2"
  | "wasabi"
  | "digitalocean-spaces"
  | "tigris"
  | "custom";

export type AddressingMode = "path" | "virtual";
export type ConnectionStatus = "verified" | "unverified" | "loading" | "error";
export type SecretStorageKind = "safe-storage" | "keyring" | "plaintext";
export type BucketStatus = "verified" | "unverified" | "loading" | "error";
export type RowType = "prefix" | "object" | "folder-marker";
export type SortColumn = "name" | "type" | "size" | "lastModified" | "storageClass";
export type SortDirection = "asc" | "desc";
export type ConflictPolicy = "ask" | "overwrite" | "skip" | "rename" | "cancel";
export type RemoteConflictPolicy = Extract<ConflictPolicy, "overwrite" | "skip" | "cancel">;
export type RemoteCopyMode = "copy" | "move";
export type TransferStatus =
  | "queued"
  | "running"
  | "canceling"
  | "succeeded"
  | "failed"
  | "canceled"
  | "skipped";
export type OperationKind =
  | "download"
  | "upload"
  | "delete"
  | "copy"
  | "rename"
  | "tag-edit"
  | "metadata-rewrite";
export type OperationStatus = TransferStatus;
export type ConfirmationLevel = "plain" | "count" | "typed";
export type PreviewKind =
  | "text"
  | "json"
  | "csv"
  | "log"
  | "image"
  | "unsupported"
  | "too-large"
  | "error";
export type DesktopIntegrationMode = "portal" | "xdg-open" | "electron-shell";
export type ImportSourceKind = "aws" | "rclone";
