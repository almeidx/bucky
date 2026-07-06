import type { OperationReport } from "../../shared/types.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import type { UploadOperationRetryContext } from "./operationQueueUploadOperationTypes.js";

export function rememberUploadRetryItem(
  context: UploadOperationRetryContext,
  item: UploadPlanItem,
): UploadPlanItem {
  if (
    !context.attemptedItems.some(
      (attempted) => attempted.path === item.path && attempted.key === item.key,
    )
  ) {
    context.attemptedItems.push(item);
  }
  return item;
}

export function uploadRetryItemsFromFailedDetails(
  attemptedItems: UploadPlanItem[],
  failedDetails: OperationReport["details"],
): UploadPlanItem[] {
  return failedDetails.flatMap((detail) => {
    const attempted = attemptedItems.find((item) => item.key === detail.key);
    return attempted ? [attempted] : [];
  });
}
