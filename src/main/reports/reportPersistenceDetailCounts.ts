import type { OperationDetail, OperationStatus } from "../../shared/types.js";

export interface OperationReportCounts {
  itemCount: number;
  succeeded: number;
  failed: number;
  canceled: number;
}

export function statusForDetails(
  restoredStatus: OperationStatus,
  details: OperationDetail[],
  counts: Pick<OperationReportCounts, "succeeded" | "failed" | "canceled">,
  aggregateCounts: Pick<OperationReportCounts, "itemCount">,
): OperationStatus {
  if (!isTerminalOperationStatus(restoredStatus)) {
    return restoredStatus;
  }
  const skipped = details.filter((detail) => detail.status === "skipped").length;
  if (counts.failed > 0) {
    return "failed";
  }
  if (
    counts.canceled > 0 ||
    (restoredStatus === "canceled" && aggregateCounts.itemCount === details.length)
  ) {
    return "canceled";
  }
  if (counts.succeeded === 0 && skipped > 0) {
    return "skipped";
  }
  return "succeeded";
}

export function detailBackedCounts(
  details: OperationDetail[],
  aggregateCounts: Pick<OperationReportCounts, "itemCount" | "failed" | "canceled">,
): OperationReportCounts {
  const detailFailed = details.filter((detail) => detail.status === "failed").length;
  const detailCanceled = details.filter((detail) => detail.status === "canceled").length;
  const preserveOperationLevelCounts = aggregateCounts.itemCount === details.length;
  return {
    itemCount: details.length,
    succeeded: details.filter((detail) => detail.status === "succeeded").length,
    failed: preserveOperationLevelCounts
      ? Math.max(detailFailed, aggregateCounts.failed)
      : detailFailed,
    canceled: preserveOperationLevelCounts
      ? Math.max(detailCanceled, aggregateCounts.canceled)
      : detailCanceled,
  };
}

function isTerminalOperationStatus(status: OperationStatus): boolean {
  return (
    status === "succeeded" || status === "failed" || status === "canceled" || status === "skipped"
  );
}
