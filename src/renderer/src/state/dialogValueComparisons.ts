import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import type { MetadataDialogValues } from "./dialogState.js";

export function areMetadataDialogValuesEqual(
  left: MetadataDialogValues,
  right: MetadataDialogValues,
): boolean {
  return (
    left.contentType === right.contentType &&
    left.contentDisposition === right.contentDisposition &&
    left.contentEncoding === right.contentEncoding &&
    left.cacheControl === right.cacheControl &&
    areStringRecordsEqual(left.userMetadata, right.userMetadata)
  );
}

export function areStringArraysEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function areStringRecordsEqual(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const leftEntries = Object.entries(left);
  return (
    leftEntries.length === Object.keys(right).length &&
    leftEntries.every(([key, value]) => right[key] === value)
  );
}

export function areBrowseTabsSameLocation(left?: BrowseTabState, right?: BrowseTabState): boolean {
  return (
    left?.id === right?.id &&
    left?.connectionId === right?.connectionId &&
    left?.bucket === right?.bucket &&
    left?.prefix === right?.prefix
  );
}

export function areObjectRowsEqual(left: ObjectRow[], right: ObjectRow[]): boolean {
  return (
    left.length === right.length &&
    left.every((row, index) => {
      const other = right[index]!;
      return row.id === other.id && row.type === other.type && row.key === other.key;
    })
  );
}
