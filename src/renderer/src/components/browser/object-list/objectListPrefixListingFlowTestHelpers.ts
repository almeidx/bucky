import type { BuckyApi } from "../../../../../preload/api.js";
import type { ObjectRow } from "../../../../../shared/types.js";

export type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;

export function startupRow(key: string, size = 12): ObjectRow {
  return {
    id: `object:${key}`,
    type: "object",
    key,
    displayName: key,
    size,
  };
}

export function prefixResult(rows: ObjectRow[]): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "",
    rows,
    isTruncated: false,
    loadedCount: rows.length,
    statusMessage: "End of prefix.",
  };
}
