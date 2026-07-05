import type { OperationId, OperationReport } from "../shared/types.js";
import { e2eTimestamp } from "./e2eMockFixtureConstants.js";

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
