import type { OperationDetail, OperationReport, TransferItem } from "../../../../shared/types.js";

export const VISIBLE_TRANSFER_LIMIT = 8;
export const VISIBLE_OPERATION_REPORT_LIMIT = 3;
export const VISIBLE_OPERATION_DETAIL_LIMIT = 8;

export interface TransferDrawerListSlice<T> {
  hiddenCount: number;
  visibleItems: T[];
}

export function visibleTransfers(transfers: TransferItem[]): TransferDrawerListSlice<TransferItem> {
  return visibleListSlice(transfers, VISIBLE_TRANSFER_LIMIT);
}

export function visibleOperationReports(
  reports: OperationReport[],
): TransferDrawerListSlice<OperationReport> {
  return visibleListSlice(reports, VISIBLE_OPERATION_REPORT_LIMIT);
}

export function visibleOperationDetails(
  details: OperationDetail[],
): TransferDrawerListSlice<OperationDetail> {
  return visibleListSlice(details, VISIBLE_OPERATION_DETAIL_LIMIT);
}

function visibleListSlice<T>(items: T[], limit: number): TransferDrawerListSlice<T> {
  return {
    hiddenCount: Math.max(0, items.length - limit),
    visibleItems: items.slice(0, limit),
  };
}
