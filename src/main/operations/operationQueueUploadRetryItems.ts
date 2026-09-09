import type { OperationReport } from "../../shared/types.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import type { UploadOperationRetryContext } from "./operationQueueUploadOperationTypes.js";

export function createUploadRetryItemRecorder(
  context: UploadOperationRetryContext,
): (item: UploadPlanItem) => void {
  if (context.rememberFailedItem) {
    return (item) => context.rememberFailedItem!(item);
  }
  const identities = new Set<string>();
  // Retry launches pass their source items separately. Only failures from this
  // attempt need to remain in the operation retry context.
  context.attemptedItems = [];
  return (item) => {
    const identity = JSON.stringify([item.path, item.key]);
    if (!identities.has(identity)) {
      identities.add(identity);
      context.attemptedItems.push(item);
    }
  };
}

export function uploadRetryItemsFromFailedDetails(
  attemptedItems: UploadPlanItem[],
  failedDetails: OperationReport["details"],
): UploadPlanItem[] {
  const itemsByKey = new Map<string, UploadPlanItem>();
  for (const item of attemptedItems) {
    if (!itemsByKey.has(item.key)) {
      itemsByKey.set(item.key, item);
    }
  }
  return failedDetails.flatMap((detail) => {
    const attempted = itemsByKey.get(detail.key);
    return attempted ? [attempted] : [];
  });
}
