import { normalizeUserMetadataKey, normalizeUserMetadataRecord } from "../../../../shared/modelMetadata.js";
import type { HeadObjectDetails } from "../../../../shared/types.js";
import type { MetadataDialogState, MetadataDialogValues } from "../../state/dialogState.js";
import { parseKeyValueLines } from "./keyValueDialogState.js";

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
