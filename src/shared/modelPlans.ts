import { formatBytes } from "./modelFormatting.js";
import type { ConfirmationLevel, DeletePlan, LoadAllEstimate } from "./types.js";

export { buildRenamePlan, renameDestinationKeyForRow } from "./modelRenamePlan.js";

export function estimateLoadAll(loadedCount: number, isTruncated: boolean): LoadAllEstimate {
  const estimatedObjects = isTruncated
    ? Math.max(loadedCount * 4, loadedCount + 1000)
    : loadedCount;
  const estimatedListRequests = Math.max(1, Math.ceil(estimatedObjects / 1000));
  const estimatedMemoryBytes = estimatedObjects * 320;
  return {
    estimatedObjects,
    estimatedListRequests,
    estimatedMemoryBytes,
    message: `About ${estimatedObjects.toLocaleString()} objects, ${estimatedListRequests.toLocaleString()} LIST requests, and ${formatBytes(
      estimatedMemoryBytes,
    )} RAM may be needed.`,
  };
}

export function deleteConfirmationPlan(input: {
  keys: string[];
  prefixes: string[];
  bucket: string;
  versioned?: boolean;
}): DeletePlan {
  const recursive = input.prefixes.length > 0;
  const count = input.keys.length + input.prefixes.length;
  let level: ConfirmationLevel = "plain";
  if (recursive) {
    level = "typed";
  } else if (count > 5) {
    level = "count";
  }
  const examples = [...input.keys, ...input.prefixes].slice(0, 5);
  const versioningWarning = input.versioned
    ? "This bucket appears versioned. Delete creates a delete marker and does not purge previous versions."
    : undefined;
  const typedValue = recursive
    ? input.prefixes.length === 1
      ? input.prefixes[0]
      : input.bucket
    : undefined;
  return {
    level,
    typedValue,
    examples,
    versioningWarning,
    message:
      level === "typed"
        ? `Recursive delete will enumerate ${input.prefixes.join(", ")} as it runs; the total is still being discovered. Type ${typedValue === input.bucket ? "the bucket name" : "the exact prefix"} before deleting.`
        : level === "count"
          ? `Delete ${count.toLocaleString()} selected objects?`
          : count > 1
            ? `Delete ${count.toLocaleString()} selected objects?`
            : `Delete ${examples[0] ?? "selected object"}?`,
  };
}
