import {
  normalizeUserMetadataKey,
  normalizeUserMetadataRecord,
} from "../../../../shared/modelMetadata.js";
import type { HeadObjectDetails } from "../../../../shared/types.js";
import type { MetadataDialogState, MetadataDialogValues } from "../../state/dialogStore.js";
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

export function metadataDialogValuesEqual(
  left: MetadataDialogValues,
  right: MetadataDialogValues,
): boolean {
  return (
    left.contentType === right.contentType &&
    left.contentDisposition === right.contentDisposition &&
    left.contentEncoding === right.contentEncoding &&
    left.cacheControl === right.cacheControl &&
    stringRecordsEqual(left.userMetadata, right.userMetadata)
  );
}

function normalizeOptionalMetadataValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : undefined;
}

function stringRecordsEqual(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftEntries = Object.entries(left).sort(([leftKey], [rightKey]) =>
    leftKey.localeCompare(rightKey),
  );
  const rightEntries = Object.entries(right).sort(([leftKey], [rightKey]) =>
    leftKey.localeCompare(rightKey),
  );
  return (
    leftEntries.length === rightEntries.length &&
    leftEntries.every(
      ([key, value], index) =>
        key === rightEntries[index]?.[0] && value === rightEntries[index]?.[1],
    )
  );
}
