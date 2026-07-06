import type { OperationId, OperationReport } from "../../shared/types.js";

export function makeReport(id: string, status: OperationReport["status"]): OperationReport {
  return {
    id: id as OperationId,
    kind: "download",
    status,
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:01.000Z",
    summary: `${id} ${status}`,
    itemCount: 0,
    succeeded: status === "succeeded" ? 1 : 0,
    failed: status === "failed" ? 1 : 0,
    canceled: status === "canceled" ? 1 : 0,
    details: [],
  };
}
