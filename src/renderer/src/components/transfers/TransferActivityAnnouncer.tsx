import { useEffect, useRef, useState, type ReactElement } from "react";
import type {
  OperationReport,
  OperationStatus,
  TransferItem,
  TransferStatus,
} from "../../../../shared/types.js";

type ActivityStatus = OperationStatus | TransferStatus;

interface TransferActivityAnnouncement {
  message: string;
  revision: number;
}

const STATUS_ORDER: readonly ActivityStatus[] = [
  "queued",
  "running",
  "canceling",
  "succeeded",
  "failed",
  "canceled",
  "skipped",
];

export function TransferActivityAnnouncer({
  reports,
  transfers,
}: {
  reports: OperationReport[];
  transfers: TransferItem[];
}): ReactElement {
  const previousStatusesRef = useRef<Map<string, ActivityStatus> | undefined>(undefined);
  const [announcement, setAnnouncement] = useState<TransferActivityAnnouncement>();

  useEffect(() => {
    const statuses = activityStatuses(reports, transfers);
    const previousStatuses = previousStatusesRef.current;
    previousStatusesRef.current = statuses;
    if (!previousStatuses) {
      return;
    }
    const changedStatuses = [...statuses].flatMap(([id, status]) =>
      previousStatuses.get(id) === status ? [] : [status],
    );
    if (changedStatuses.length > 0) {
      const message = transferActivityAnnouncement(changedStatuses);
      setAnnouncement((current) => ({ message, revision: (current?.revision ?? 0) + 1 }));
    }
  }, [reports, transfers]);

  return (
    <output aria-atomic="true" aria-label="Transfer updates" aria-live="polite" className="sr-only">
      {announcement && <span key={announcement.revision}>{announcement.message}</span>}
    </output>
  );
}

function activityStatuses(
  reports: readonly OperationReport[],
  transfers: readonly TransferItem[],
): Map<string, ActivityStatus> {
  const reportsByOperationId = new Map(reports.map((report) => [report.id, report] as const));
  return new Map([
    ...reports.map((report) => [`operation:${report.id}`, report.status] as const),
    ...transfers
      .filter((transfer) => {
        const report = reportsByOperationId.get(transfer.operationId);
        return !report || shouldAnnounceTransferAlongsideReport(transfer.status, report.status);
      })
      .map((transfer) => [`transfer:${transfer.id}`, transfer.status] as const),
  ]);
}

function shouldAnnounceTransferAlongsideReport(
  transferStatus: TransferStatus,
  reportStatus: OperationStatus,
): boolean {
  return (
    transferStatus !== reportStatus &&
    (transferStatus === "failed" || transferStatus === "canceled" || transferStatus === "skipped")
  );
}

function transferActivityAnnouncement(statuses: readonly ActivityStatus[]): string {
  const counts = new Map<ActivityStatus, number>();
  for (const status of statuses) {
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const summary = STATUS_ORDER.flatMap((status) => {
    const count = counts.get(status);
    return count ? [`${count} ${status}`] : [];
  }).join(", ");
  return `Transfer activity updated: ${summary}.`;
}
