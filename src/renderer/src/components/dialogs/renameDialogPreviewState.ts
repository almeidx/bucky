import { formatCount } from "../../../../shared/modelFormatting.js";
import { renameDestinationKeyForRow } from "../../../../shared/modelRenamePlan.js";
import type { ObjectRow } from "../../../../shared/types.js";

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
