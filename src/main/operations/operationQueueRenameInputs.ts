import { isRecord } from "../../shared/guards.js";
import { assertRenamePlanSafety } from "../../shared/modelRenamePlan.js";
import type { RenamePlan, RenamePlanItem, RenamePrefixPlanItem } from "../../shared/types.js";
import {
  normalizeNonEmptyString,
  normalizeRequiredBoolean,
  normalizeRequiredString,
  normalizeStringValue,
} from "../normalization.js";
import {
  normalizeOptionalObjectSize,
  normalizeOptionalPlanString,
  normalizeRemoteConflictPolicy,
} from "./operationQueueInputPrimitives.js";

export function normalizeRenamePlan(input: unknown): RenamePlan {
  if (!isRecord(input)) {
    throw new Error("Rename plan must be an object.");
  }
  const plan: RenamePlan = {
    operation: normalizeRemoteCopyMode(input.operation),
    sourceBucket: normalizeRequiredString(input.sourceBucket, "Source bucket"),
    destinationBucket: normalizeRequiredString(input.destinationBucket, "Destination bucket"),
    remoteConflictPolicy: normalizeRemoteConflictPolicy(input.remoteConflictPolicy),
    items: normalizeRenamePlanItems(input.items),
    requiresMultipartCopy: normalizeRequiredBoolean(
      input.requiresMultipartCopy,
      "Requires multipart copy",
    ),
    warning: normalizeRequiredString(input.warning, "Rename warning"),
  };
  const sourcePrefix = normalizeOptionalPlanString(input.sourcePrefix, "Source prefix");
  if (sourcePrefix !== undefined) {
    plan.sourcePrefix = sourcePrefix;
  }
  const destinationPrefix = normalizeOptionalPlanString(
    input.destinationPrefix,
    "Destination prefix",
  );
  if (destinationPrefix !== undefined) {
    plan.destinationPrefix = destinationPrefix;
  }
  const prefixItems = normalizeRenamePrefixPlanItems(input.prefixItems);
  if (prefixItems !== undefined) {
    plan.prefixItems = prefixItems;
  }
  const shouldDeleteOriginals = plan.operation === "move";
  if (plan.items.some((item) => item.deleteOriginalAfterCopy !== shouldDeleteOriginals)) {
    throw new Error("Rename item delete behavior must match the remote copy operation.");
  }
  if (plan.items.length === 0 && (plan.prefixItems?.length ?? 0) === 0) {
    throw new Error("Rename plan must include at least one object or prefix.");
  }
  assertRenamePlanSafety(plan);
  return plan;
}

function normalizeRenamePlanItems(value: unknown): RenamePlanItem[] {
  if (!Array.isArray(value)) {
    throw new Error("Rename items must be an array.");
  }
  return value.map((item) => {
    if (!isRecord(item)) {
      throw new Error("Rename items must contain only objects.");
    }
    const normalized: RenamePlanItem = {
      sourceKey: normalizeNonEmptyString(item.sourceKey, "Object key"),
      destinationKey: normalizeNonEmptyString(item.destinationKey, "Destination object key"),
      deleteOriginalAfterCopy: normalizeDeleteOriginalAfterCopy(item.deleteOriginalAfterCopy),
    };
    const size = normalizeOptionalObjectSize(item.size);
    if (size !== undefined) {
      normalized.size = size;
    }
    return normalized;
  });
}

function normalizeRemoteCopyMode(value: unknown): RenamePlan["operation"] {
  if (value === undefined) {
    return "move";
  }
  if (value !== "copy" && value !== "move") {
    throw new Error("Remote copy operation is invalid.");
  }
  return value;
}

function normalizeRenamePrefixPlanItems(value: unknown): RenamePrefixPlanItem[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error("Rename prefix items must be an array.");
  }
  return value.map((item) => {
    if (!isRecord(item)) {
      throw new Error("Rename prefix items must contain only objects.");
    }
    return {
      sourcePrefix: normalizeNonEmptyString(item.sourcePrefix, "Source prefix"),
      destinationPrefix: normalizeStringValue(item.destinationPrefix, "Destination prefix"),
    };
  });
}

function normalizeDeleteOriginalAfterCopy(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new Error("Rename items must declare whether to delete the original after copy.");
  }
  return value;
}
