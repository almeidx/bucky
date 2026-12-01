export const APP_NAME = "Bucky";
export const APP_VERSION = "0.1.0-alpha.20";
export const CONFIG_SCHEMA_VERSION = 2;
export const STATE_SCHEMA_VERSION = 1;
export const MAX_LIST_KEYS = 1000;
export const MAX_OBJECT_TAGS = 10;
export const DEFAULT_CONNECTION_CONCURRENCY = 6;
export const DEFAULT_ROW_SOFT_CEILING = 250_000;
export const DEFAULT_PREVIEW_BYTE_LIMIT = 2 * 1024 * 1024;
export const DEFAULT_PREVIEW_TIMEOUT_MS = 5_000;
export const DEFAULT_IMAGE_PIXEL_LIMIT = 32_000_000;
export const DEFAULT_PRESIGN_SECONDS = 60 * 60;
export const MAX_SIGV4_PRESIGN_SECONDS = 7 * 24 * 60 * 60;
export const SINGLE_COPY_LIMIT_BYTES = 5 * 1024 * 1024 * 1024;
export const SERVICE_NAME = "Bucky S3 Browser";
export const PLAINTEXT_CONSENT_REQUIRED_ERROR =
	"Secure credential storage is unavailable or encryption failed. Saving requires explicit acceptance of plaintext credential storage.";
export const CONNECTION_CREATION_ROLLBACK_FAILED_ERROR =
	"Failed to remove the new connection after credential saving failed.";
/** `ListPrefixResult.statusMessage` of a listing with nothing further to load. */
export const END_OF_PREFIX_STATUS = "End of prefix.";
export const E2E_BOOT_RELEASE_CHANNEL = "bucky:e2e:release-boot";

/** Activity history excludes active work; complete report results stay on disk. */
export const TERMINAL_TRANSFER_LIMIT = 200;
export const TERMINAL_REPORT_LIMIT = 20;
export const REPORT_DETAIL_PREVIEW_LIMIT = 20;
