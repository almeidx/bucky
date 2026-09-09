import type {
  ConnectionId,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../shared/types.js";
import { e2eTimestamp } from "./e2eMockFixtureConstants.js";
import { e2eConnectionId } from "./e2eMockFixtureConstants.js";

export function makeReport(
  kind: OperationReport["kind"],
  summary: string,
  sequence: number,
): OperationReport {
  return {
    id: `op_e2e_${kind}_${sequence}` as OperationId,
    kind,
    status: "queued",
    createdAt: e2eTimestamp,
    updatedAt: e2eTimestamp,
    summary,
    itemCount: 1,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}

export function makeTransferStressFixtures(large = false): {
  reports: OperationReport[];
  transfers: TransferItem[];
} {
  if (large) {
    return {
      reports: [],
      transfers: Array.from({ length: 1_200 }, (_, index) =>
        makeTransfer(index + 1, "failed", `large/transfer-${index + 1}.bin`),
      ),
    };
  }
  const transfers = [
    makeTransfer(1, "running", "active/running-01.bin"),
    makeTransfer(2, "running", `active/${"long-unbroken-segment".repeat(16)}.bin`),
    makeTransfer(3, "queued", "active/queued-03.bin"),
    makeTransfer(4, "failed", "active/failed-04.bin"),
    makeTransfer(5, "succeeded", "history/succeeded-05.bin"),
    makeTransfer(6, "succeeded", "history/succeeded-06.bin"),
    makeTransfer(7, "canceled", "history/canceled-07.bin"),
    makeTransfer(8, "skipped", "history/skipped-08.bin"),
    makeTransfer(9, "succeeded", "history/succeeded-09.bin"),
    makeTransfer(10, "canceled", "history/canceled-10.bin"),
    makeTransfer(11, "skipped", "history/skipped-11.bin"),
    makeTransfer(12, "succeeded", "history/last-succeeded-12.bin"),
  ];
  const reports: OperationReport[] = [
    makeStressReport(1, "running", "2 downloads are still running."),
    makeStressReport(2, "failed", "1 download needs attention."),
    makeStressReport(3, "succeeded", "Upload completed."),
    makeStressReport(4, "canceled", "Delete canceled."),
  ];
  return { reports, transfers };
}

function makeTransfer(sequence: number, status: TransferItem["status"], key: string): TransferItem {
  const completed = status === "succeeded" || status === "canceled" || status === "skipped";
  return {
    id: `transfer_e2e_stress_${sequence}` as TransferId,
    operationId: `op_e2e_stress_${sequence}` as OperationId,
    kind: sequence % 2 === 0 ? "upload" : "download",
    status,
    connectionId: e2eConnectionId as ConnectionId,
    bucket: "example-backups",
    key,
    destination: status === "succeeded" ? `/tmp/bucky-e2e-downloads/${sequence}.bin` : undefined,
    bytesTotal: 10_000,
    bytesDone: status === "running" ? 4_000 : completed ? 10_000 : 0,
    startedAt: e2eTimestamp,
    completedAt: completed ? e2eTimestamp : undefined,
    attempts: status === "failed" ? 2 : 1,
    message: status === "failed" ? "Provider request failed." : "Stress fixture.",
  };
}

function makeStressReport(
  sequence: number,
  status: OperationReport["status"],
  summary: string,
): OperationReport {
  return {
    id: `op_e2e_stress_report_${sequence}` as OperationId,
    kind: sequence % 2 === 0 ? "download" : "upload",
    status,
    createdAt: e2eTimestamp,
    updatedAt: e2eTimestamp,
    summary,
    itemCount: 2,
    succeeded: status === "succeeded" ? 2 : 0,
    failed: status === "failed" ? 1 : 0,
    canceled: status === "canceled" ? 2 : 0,
    details: [
      {
        key: `report/item-${sequence}-a.bin`,
        status: status === "failed" ? "failed" : status === "canceled" ? "canceled" : "succeeded",
        message: summary,
      },
      {
        key: `report/item-${sequence}-b.bin`,
        status: status === "canceled" ? "canceled" : "succeeded",
        message: summary,
      },
    ],
    retryable: status === "failed",
  };
}
