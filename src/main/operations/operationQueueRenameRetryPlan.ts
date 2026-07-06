import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import type { OperationReport, RenamePlan, RenamePlanItem } from "../../shared/types.js";

export function renameRetryPlanFromFailedDetails(input: {
  plan: RenamePlan;
  attemptedItems: RenamePlanItem[];
  failedDetails: OperationReport["details"];
}): RenamePlan {
  const items = input.failedDetails.flatMap((detail) => {
    if (!detail.targetKey) {
      return [];
    }
    const attempted = input.attemptedItems.find(
      (item) => item.sourceKey === detail.key && item.destinationKey === detail.targetKey,
    );
    const retryItem: RenamePlanItem = {
      sourceKey: detail.key,
      destinationKey: detail.targetKey,
      deleteOriginalAfterCopy:
        attempted?.deleteOriginalAfterCopy ?? input.plan.operation === "move",
    };
    if (attempted?.size !== undefined) {
      retryItem.size = attempted.size;
    }
    return [retryItem];
  });
  if (items.length === 0) {
    throw new Error("Rename report has no failed object moves to retry.");
  }
  return {
    ...input.plan,
    items,
    prefixItems: [],
    requiresMultipartCopy: items.some((item) => (item.size ?? 0) > SINGLE_COPY_LIMIT_BYTES),
  };
}
