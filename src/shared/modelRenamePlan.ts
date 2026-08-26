import { SINGLE_COPY_LIMIT_BYTES } from "./constants.js";
import type {
  ObjectRow,
  RenamePlan,
  RenamePlanItem,
  RemoteCopyMode,
  RemoteConflictPolicy,
} from "./types.js";

export function buildRenamePlan(input: {
  sourceBucket: string;
  destinationBucket: string;
  sourcePrefix?: string;
  currentPrefix?: string;
  destinationPrefix?: string;
  operation?: RemoteCopyMode;
  remoteConflictPolicy?: RemoteConflictPolicy;
  rows: ObjectRow[];
}): RenamePlan {
  const operation = input.operation ?? "move";
  const destinationPrefix = input.destinationPrefix ?? "";
  const items: RenamePlanItem[] = input.rows
    .filter((row) => row.type !== "prefix")
    .map((row) => {
      return {
        sourceKey: row.key,
        destinationKey: renameDestinationKeyForRow(
          row,
          destinationPrefix,
          input.currentPrefix ?? input.sourcePrefix ?? "",
        ),
        size: row.size,
        deleteOriginalAfterCopy: operation === "move",
      };
    });
  const prefixItems = input.rows
    .filter((row) => row.type === "prefix")
    .map((row) => ({
      sourcePrefix: row.key,
      destinationPrefix,
    }));
  return {
    operation,
    sourceBucket: input.sourceBucket,
    destinationBucket: input.destinationBucket,
    sourcePrefix: input.sourcePrefix,
    ...(destinationPrefix ? { destinationPrefix } : {}),
    remoteConflictPolicy: input.remoteConflictPolicy ?? "cancel",
    items,
    prefixItems,
    requiresMultipartCopy: items.some((item) => (item.size ?? 0) > SINGLE_COPY_LIMIT_BYTES),
    warning:
      operation === "move"
        ? "S3 move is copy followed by delete. Originals are deleted only after their copy succeeds; partial failure may leave data in both places."
        : "S3 copy leaves originals in place. Partial failure may leave only some destination objects copied.",
  };
}

export function renamePlanSafetyError(plan: RenamePlan): string | undefined {
  if (plan.sourceBucket !== plan.destinationBucket) {
    return undefined;
  }
  const operation = plan.operation === "copy" ? "Copy" : "Move";
  if (plan.items.some((item) => item.sourceKey === item.destinationKey)) {
    return `${operation} destination must differ from every selected source object.`;
  }
  const sourcePrefixes = plan.prefixItems?.map((item) => item.sourcePrefix) ?? [];
  if (
    plan.prefixItems?.some((item) =>
      sourcePrefixes.some((sourcePrefix) => item.destinationPrefix.startsWith(sourcePrefix)),
    )
  ) {
    return `${operation} destination must be outside every selected source prefix in the same bucket.`;
  }
  return undefined;
}

export function assertRenamePlanSafety(plan: RenamePlan): void {
  const error = renamePlanSafetyError(plan);
  if (error) {
    throw new Error(error);
  }
}

export function renameDestinationKeyForRow(
  row: ObjectRow,
  destinationPrefix: string,
  currentPrefix = "",
): string {
  if (row.type === "prefix") {
    return destinationPrefix || row.key;
  }
  return `${destinationPrefix}${renameObjectSuffix(row, currentPrefix)}`;
}

function renameObjectSuffix(row: ObjectRow, currentPrefix: string): string {
  if (currentPrefix && row.key.startsWith(currentPrefix)) {
    return row.key.slice(currentPrefix.length);
  }
  if (row.type === "folder-marker" && row.key.endsWith("/")) {
    const withoutTrailingSlash = row.key.slice(0, -1);
    const segmentStart = withoutTrailingSlash.lastIndexOf("/") + 1;
    return `${withoutTrailingSlash.slice(segmentStart)}/`;
  }
  const segmentStart = row.key.lastIndexOf("/") + 1;
  return row.key.slice(segmentStart) || row.key;
}
