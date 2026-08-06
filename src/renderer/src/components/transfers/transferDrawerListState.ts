import type {
  OperationReport,
  OperationStatus,
  TransferItem,
  TransferStatus,
} from "../../../../shared/types.js";

export type TransferActivityTab = "active" | "history";

export interface TransferActivitySection {
  reports: OperationReport[];
  transfers: TransferItem[];
}

export interface TransferActivitySections {
  active: TransferActivitySection;
  history: TransferActivitySection;
}

export function partitionTransferActivity(
  transfers: TransferItem[],
  reports: OperationReport[],
): TransferActivitySections {
  return {
    active: {
      transfers: transfers.filter((transfer) => isActiveActivityStatus(transfer.status)),
      reports: reports.filter((report) => isActiveActivityStatus(report.status)),
    },
    history: {
      transfers: transfers.filter((transfer) => !isActiveActivityStatus(transfer.status)),
      reports: reports.filter((report) => !isActiveActivityStatus(report.status)),
    },
  };
}

export function transferActivityEntryCount(section: TransferActivitySection): number {
  return section.transfers.length + section.reports.length;
}

export function defaultTransferActivityTab(
  sections: TransferActivitySections,
): TransferActivityTab {
  return transferActivityEntryCount(sections.active) > 0 ? "active" : "history";
}

export function transferActivityTabHasEntries(
  sections: TransferActivitySections,
  tab: TransferActivityTab,
): boolean {
  return transferActivityEntryCount(sections[tab]) > 0;
}

export function transferActivitySummary(sections: TransferActivitySections): string {
  const inProgressCount =
    sections.active.transfers.filter((transfer) => transfer.status !== "failed").length +
    sections.active.reports.filter((report) => report.status !== "failed").length;
  const attentionCount =
    sections.active.transfers.filter((transfer) => transfer.status === "failed").length +
    sections.active.reports.filter((report) => report.status === "failed").length;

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
  if (historyCount > 0) {
    return `${historyCount} recent ${historyCount === 1 ? "entry" : "entries"}`;
  }
  return "No transfer activity";
}

export function transferActivityTabSummary(
  sections: TransferActivitySections,
  tab: TransferActivityTab,
): string {
  if (tab === "active") {
    return transferActivitySummary(sections);
  }
  const latestReport = sections.history.reports[0];
  if (latestReport) {
    return latestReport.summary;
  }
  const historyCount = transferActivityEntryCount(sections.history);
  if (historyCount === 0) {
    return "No transfer activity";
  }
  return `${historyCount} recent ${historyCount === 1 ? "entry" : "entries"}`;
}

function isActiveActivityStatus(status: TransferStatus | OperationStatus): boolean {
  return (
    status === "queued" || status === "running" || status === "canceling" || status === "failed"
  );
}
