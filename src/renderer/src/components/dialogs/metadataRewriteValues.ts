import {
	isBlockingMetadataRewriteWarning,
	metadataRewriteRestoreWarning,
	normalizeUserMetadataKey,
	normalizeUserMetadataRecord,
	validateMetadataRewrite,
} from "../../../../shared/modelMetadata.js";
import type { ConnectionId, HeadObjectDetails } from "../../../../shared/types.js";
import {
	areMetadataDialogValuesEqual,
	type MetadataDialogState,
	type MetadataDialogValues,
} from "../../state/dialogState.js";
import { hasDuplicateKeyValueKeys, parseKeyValueLines, uniqueTrimmedStrings } from "./keyValueDialogState.js";

export function metadataValuesFromDetails(details: HeadObjectDetails): MetadataDialogValues {
	return {
		contentType: normalizeOptionalMetadataValue(details.contentType),
		contentDisposition: normalizeOptionalMetadataValue(details.contentDisposition),
		contentEncoding: normalizeOptionalMetadataValue(details.contentEncoding),
		cacheControl: normalizeOptionalMetadataValue(details.cacheControl),
		userMetadata: normalizeUserMetadataRecord(details.metadata),
	};
}

export function metadataValuesFromDialog(dialog: MetadataDialogState): MetadataDialogValues {
	return {
		contentType: normalizeOptionalMetadataValue(dialog.contentType),
		contentDisposition: normalizeOptionalMetadataValue(dialog.contentDisposition),
		contentEncoding: normalizeOptionalMetadataValue(dialog.contentEncoding),
		cacheControl: normalizeOptionalMetadataValue(dialog.cacheControl),
		userMetadata: parseKeyValueLines(dialog.userMetadata, {
			normalizeKey: normalizeUserMetadataKey,
		}),
	};
}

function normalizeOptionalMetadataValue(value: string | undefined): string | undefined {
	const trimmed = value?.trim() ?? "";
	return trimmed ? trimmed : undefined;
}

export interface MetadataRewriteFormValues {
	cacheControl: string;
	contentDisposition: string;
	contentEncoding: string;
	contentType: string;
	userMetadata: string;
}

export function metadataRewriteFormValues(dialog: MetadataDialogState): MetadataRewriteFormValues {
	return {
		cacheControl: dialog.cacheControl,
		contentDisposition: dialog.contentDisposition,
		contentEncoding: dialog.contentEncoding,
		contentType: dialog.contentType,
		userMetadata: dialog.userMetadata,
	};
}

export function metadataDialogWithFormValues(
	dialog: MetadataDialogState,
	values: MetadataRewriteFormValues,
): MetadataDialogState {
	return {
		...dialog,
		cacheControl: values.cacheControl,
		contentDisposition: values.contentDisposition,
		contentEncoding: values.contentEncoding,
		contentType: values.contentType,
		userMetadata: values.userMetadata,
	};
}

const DUPLICATE_USER_METADATA_KEYS_WARNING = "User metadata keys are case-insensitive and must be unique.";
const EMPTY_USER_METADATA_KEY_WARNING = "User metadata keys cannot be empty.";

export function metadataDialogWarnings(dialog: MetadataDialogState): string[] {
	const metadata = metadataValuesFromDialog(dialog);
	const blockingValidationWarnings = validateMetadataRewrite({
		connectionId: "" as ConnectionId,
		bucket: "",
		key: "",
		contentType: metadata.contentType,
		contentDisposition: metadata.contentDisposition,
		contentEncoding: metadata.contentEncoding,
		cacheControl: metadata.cacheControl,
		userMetadata: metadata.userMetadata,
	}).filter(isBlockingMetadataRewriteWarning);
	return uniqueTrimmedStrings(
		[
			...blockingValidationWarnings,
			metadataDialogHasDuplicateUserMetadata(dialog) ? DUPLICATE_USER_METADATA_KEYS_WARNING : undefined,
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
		metadataDialogHasDuplicateUserMetadata(dialog) ? DUPLICATE_USER_METADATA_KEYS_WARNING : undefined,
	].filter((warning): warning is string => Boolean(warning));
}

export function metadataDialogHasChanges(dialog: MetadataDialogState): boolean {
	return !areMetadataDialogValuesEqual(metadataValuesFromDialog(dialog), dialog.original);
}

export function metadataDialogHasInvalidUserMetadata(dialog: MetadataDialogState): boolean {
	return Object.keys(metadataValuesFromDialog(dialog).userMetadata).some((key) => key.trim() === "");
}

export function metadataDialogHasDuplicateUserMetadata(dialog: MetadataDialogState): boolean {
	return hasDuplicateKeyValueKeys(dialog.userMetadata, {
		caseInsensitive: true,
		normalizeKey: normalizeUserMetadataKey,
	});
}

export function isMetadataRewriteSubmittable(dialog: MetadataDialogState): boolean {
	return (
		!metadataRewriteRestoreWarning(dialog.storageClass) &&
		!metadataDialogHasInvalidUserMetadata(dialog) &&
		!metadataDialogHasDuplicateUserMetadata(dialog) &&
		metadataDialogHasChanges(dialog)
	);
}
