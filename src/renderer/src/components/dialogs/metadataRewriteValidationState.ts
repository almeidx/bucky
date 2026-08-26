import {
  METADATA_REWRITE_IMPLEMENTATION_NOTICE,
  metadataRewriteRestoreWarning,
  normalizeUserMetadataKey,
  validateMetadataRewrite,
} from "../../../../shared/modelMetadata.js";
import type { ConnectionId } from "../../../../shared/types.js";
import type { MetadataDialogState } from "../../state/dialogStore.js";
import { hasDuplicateKeyValueKeys, uniqueTrimmedStrings } from "./keyValueDialogState.js";
import { metadataDialogValuesEqual, metadataValuesFromDialog } from "./metadataRewriteValues.js";

const NO_METADATA_CHANGES_WARNING = "No metadata changes were provided.";
const DUPLICATE_USER_METADATA_KEYS_WARNING =
  "User metadata keys are case-insensitive and must be unique.";
const EMPTY_USER_METADATA_KEY_WARNING = "User metadata keys cannot be empty.";

export function metadataDialogWarnings(dialog: MetadataDialogState): string[] {
  const metadata = metadataValuesFromDialog(dialog);
  const validationWarnings = validateMetadataRewrite({
    connectionId: "" as ConnectionId,
    bucket: "",
    key: "",
    contentType: metadata.contentType,
    contentDisposition: metadata.contentDisposition,
    contentEncoding: metadata.contentEncoding,
    cacheControl: metadata.cacheControl,
    userMetadata: metadata.userMetadata,
  }).filter((warning) => warning !== NO_METADATA_CHANGES_WARNING);
  const blockingValidationWarnings = validationWarnings.filter(
    (warning) => warning !== METADATA_REWRITE_IMPLEMENTATION_NOTICE,
  );
  return uniqueTrimmedStrings(
    [
      ...blockingValidationWarnings,
      metadataDialogHasDuplicateUserMetadata(dialog)
        ? DUPLICATE_USER_METADATA_KEYS_WARNING
        : undefined,
      metadataRewriteRestoreWarning(dialog.storageClass),
    ].filter((warning): warning is string => Boolean(warning)),
  );
}

export function metadataDialogOperationalWarnings(dialog: MetadataDialogState): string[] {
  const userMetadataWarnings = new Set(metadataDialogUserMetadataWarnings(dialog));
  return metadataDialogWarnings(dialog).filter((warning) => !userMetadataWarnings.has(warning));
}

export function metadataDialogUserMetadataWarnings(dialog: MetadataDialogState): string[] {
  return [
    metadataDialogHasInvalidUserMetadata(dialog) ? EMPTY_USER_METADATA_KEY_WARNING : undefined,
    metadataDialogHasDuplicateUserMetadata(dialog)
      ? DUPLICATE_USER_METADATA_KEYS_WARNING
      : undefined,
  ].filter((warning): warning is string => Boolean(warning));
}

export function metadataDialogHasChanges(dialog: MetadataDialogState): boolean {
  return !metadataDialogValuesEqual(metadataValuesFromDialog(dialog), dialog.original);
}

export function metadataDialogHasInvalidUserMetadata(dialog: MetadataDialogState): boolean {
  return Object.keys(metadataValuesFromDialog(dialog).userMetadata).some(
    (key) => key.trim() === "",
  );
}

export function metadataDialogHasDuplicateUserMetadata(dialog: MetadataDialogState): boolean {
  return hasDuplicateKeyValueKeys(dialog.userMetadata, {
    caseInsensitive: true,
    normalizeKey: normalizeUserMetadataKey,
  });
}
