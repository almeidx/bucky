import { describe, expect, it } from "vitest";
import { OperationQueueRuntimeRecords } from "./operationQueueRuntimeRecords.js";
import {
  makeRecordsState,
  makeReport,
  snapshotReport,
} from "./operationQueueRuntimeTestHarness.js";

describe("operation queue runtime records", () => {
  it("does not emit when a late summary update targets a terminal report", () => {
    const report = makeReport("failed", "provider failed", { failed: 1 });
    const state = makeRecordsState({ reports: [report] });
    const records = new OperationQueueRuntimeRecords(state);
    const snapshot = snapshotReport(report);

    records.updateReportSummary(report, "Late progress update.");

    expect(snapshotReport(report)).toEqual(snapshot);
    expect(state.emit).not.toHaveBeenCalled();
  });

  it("emits when a progress summary updates a non-terminal report", () => {
    const report = makeReport("running", "Download running.");
    const state = makeRecordsState({ reports: [report] });
    const records = new OperationQueueRuntimeRecords(state);

    records.updateReportSummary(report, "Downloading 3 of 5 bytes.");

    expect(report.summary).toBe("Downloading 3 of 5 bytes.");
    expect(state.emit).toHaveBeenCalledTimes(1);
  });
});
