import type {
  OperationId,
  OperationReport,
  OperationStatus,
  TransferItem,
  TransferStatus,
} from "../../../../shared/types.js";

export type TransferActivityTab = "active" | "history";

export interface TransferActivityGroup {
  operationId: OperationId;
  report?: OperationReport;
  status: OperationStatus | TransferStatus;
  transfers: TransferItem[];
}

export interface TransferActivitySection {
  groups: TransferActivityGroup[];
}

export interface TransferActivitySections {
  active: TransferActivitySection;
  history: TransferActivitySection;
}

export function partitionTransferActivity(
  transfers: TransferItem[],
  reports: OperationReport[],
): TransferActivitySections {
  const transfersByOperationId = Map.groupBy(transfers, (transfer) => transfer.operationId);
  const reportOperationIds = new Set(reports.map((report) => report.id));
  const groups: TransferActivityGroup[] = reports.map((report) => ({
    operationId: report.id,
    report,
    status: report.status,
    transfers: transfersByOperationId.get(report.id) ?? [],
  }));
  const orphanOperationIds = new Set<OperationId>();

  for (const transfer of transfers) {
    if (
      reportOperationIds.has(transfer.operationId) ||
      orphanOperationIds.has(transfer.operationId)
    ) {
      continue;
    }
    orphanOperationIds.add(transfer.operationId);
    const orphanTransfers = transfersByOperationId.get(transfer.operationId) ?? [transfer];
    groups.push({
      operationId: transfer.operationId,
      status: orphanTransferGroupStatus(orphanTransfers),
      transfers: orphanTransfers,
    });
  }

  return {
    active: { groups: groups.filter((group) => isActiveActivityStatus(group.status)) },
    history: { groups: groups.filter((group) => !isActiveActivityStatus(group.status)) },
  };
}

export function transferActivityEntryCount(section: TransferActivitySection): number {
  return section.groups.length;
}

export function defaultTransferActivityTab(
  sections: TransferActivitySections,
): TransferActivityTab {
  return transferActivityEntryCount(sections.active) > 0 ? "active" : "history";
}

export function transferActivitySummary(sections: TransferActivitySections): string {
  const inProgressCount = sections.active.groups.filter(
    (group) => group.status !== "failed",
  ).length;
  const attentionCount = sections.active.groups.filter((group) => group.status === "failed").length;

  if (inProgressCount > 0 && attentionCount > 0) {
    return `${inProgressCount} in progress · ${attentionCount} ${attentionCount === 1 ? "needs" : "need"} attention`;
  }
  if (inProgressCount > 0) {
    return `${inProgressCount} in progress`;
  }
  if (attentionCount > 0) {
    return `${attentionCount} ${attentionCount === 1 ? "needs" : "need"} attention`;
  }

  const historyCount = transferActivityEntryCount(sections.history);
  return `${historyCount} recent ${historyCount === 1 ? "activity" : "activities"}`;
}

function orphanTransferGroupStatus(transfers: TransferItem[]): TransferStatus {
  return (
    transfers.find((transfer) => transfer.status === "failed")?.status ??
    transfers.find((transfer) => transfer.status === "canceling")?.status ??
    transfers.find((transfer) => transfer.status === "running")?.status ??
    transfers.find((transfer) => transfer.status === "queued")?.status ??
    transfers[0]?.status ??
    "succeeded"
  );
}

function isActiveActivityStatus(status: TransferStatus | OperationStatus): boolean {
  return (
    status === "queued" || status === "running" || status === "canceling" || status === "failed"
  );
}
