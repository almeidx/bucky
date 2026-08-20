import { formatCount } from "../../../../shared/modelFormatting.js";
import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import { renameDestinationKeyForRow } from "../../../../shared/modelRenamePlan.js";
import type { ObjectRow } from "../../../../shared/types.js";

export function renamedObjectRow(
  row: ObjectRow,
  destinationKey: string,
  prefix: string,
): ObjectRow {
  return {
    ...makeObjectRow({
      key: destinationKey,
      prefix,
      type: row.type,
      size: row.size,
      lastModified: row.lastModified,
      etag: row.etag,
      storageClass: row.storageClass,
      contentType: row.contentType,
    }),
    selected: row.selected,
  };
}

export function renameOverwriteExamples(
  rows: ObjectRow[],
  destinationPrefix: string,
  currentPrefix: string,
): string[] {
  const examples = rows.slice(0, 3).map((row) => {
    if (row.type === "prefix") {
      return `prefix ${renameDestinationKeyForRow(row, destinationPrefix, currentPrefix)}`;
    }
    return renameDestinationKeyForRow(row, destinationPrefix, currentPrefix);
  });
  const hiddenCount = rows.length - examples.length;
  return hiddenCount > 0 ? [...examples, `${formatCount(hiddenCount)} more target(s)`] : examples;
}
