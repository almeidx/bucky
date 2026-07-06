import { describe, expect, it } from "vitest";
import type { OperationId } from "../../shared/types.js";
import { cancelRuntimeOperation, cancelRuntimeTransfer } from "./operationQueueRuntimeLifecycle.js";
import {
  makeLifecycleState,
  makeReport,
  makeTransfer,
  snapshotReport,
  snapshotTransfer,
} from "./operationQueueRuntimeTestHarness.js";

describe("operation queue runtime lifecycle", () => {
  it("moves non-terminal operation reports and transfers into cancellation state", () => {
    const report = makeReport("running", "Download running.");
    const queuedTransfer = makeTransfer("queued", report.id, "queued.txt");
    const runningTransfer = makeTransfer("running", report.id, "running.txt");
    const operationController = new AbortController();
    const queuedController = new AbortController();
    const runningController = new AbortController();
    const state = makeLifecycleState({
      reports: [report],
      transfers: [queuedTransfer, runningTransfer],
      operationControllers: new Map([[report.id, operationController]]),
      abortControllers: new Map([
        [queuedTransfer.id, queuedController],
        [runningTransfer.id, runningController],
      ]),
    });

    cancelRuntimeOperation(state, report.id);

    expect(operationController.signal.aborted).toBe(true);
    expect(queuedController.signal.aborted).toBe(true);
    expect(runningController.signal.aborted).toBe(true);
    expect(report).toEqual(
      expect.objectContaining({
        status: "canceling",
        summary: "Cancel requested.",
      }),
    );
    expect(queuedTransfer).toEqual(
      expect.objectContaining({
        status: "canceled",
        message: "Canceled before download started.",
        completedAt: expect.any(String),
      }),
    );
    expect(runningTransfer).toEqual(
      expect.objectContaining({
        status: "canceling",
        message: "Cancel requested.",
      }),
    );
    expect(state.emit).toHaveBeenCalled();
  });

  it("preserves terminal operation reports when cancellation arrives late", () => {
    const terminalReports = [
      makeReport("succeeded", "download finished: 1 succeeded, 0 failed, 0 canceled, 0 skipped.", {
        succeeded: 1,
      }),
      makeReport("failed", "provider failed", { failed: 1 }),
      makeReport("canceled", "download canceled: 0 succeeded, 0 failed, 1 canceled, 0 skipped.", {
        canceled: 1,
      }),
      makeReport("skipped", "download finished: 0 succeeded, 0 failed, 0 canceled, 1 skipped."),
    ];
    const snapshots = terminalReports.map(snapshotReport);
    const state = makeLifecycleState({ reports: terminalReports });

    for (const report of terminalReports) {
      cancelRuntimeOperation(state, report.id);
    }

    expect(terminalReports.map(snapshotReport)).toEqual(snapshots);
  });

  it("preserves terminal transfers when cancellation arrives late", () => {
    const terminalTransfers = [
      makeTransfer("succeeded", "op_1" as OperationId, "success.txt", {
        bytesDone: 5,
        completedAt: "2026-07-01T00:00:00.000Z",
        destination: "/tmp/success.txt",
        message: "Download complete.",
      }),
      makeTransfer("failed", "op_1" as OperationId, "broken.txt", {
        completedAt: "2026-07-01T00:00:01.000Z",
        message: "Download failed.",
      }),
      makeTransfer("canceled", "op_1" as OperationId, "canceled.txt", {
        completedAt: "2026-07-01T00:00:02.000Z",
        message: "Canceled.",
      }),
      makeTransfer("skipped", "op_1" as OperationId, "skip.txt", {
        completedAt: "2026-07-01T00:00:03.000Z",
        message: "Skipped.",
      }),
    ];
    const snapshots = terminalTransfers.map(snapshotTransfer);
    const state = makeLifecycleState({ transfers: terminalTransfers });

    for (const transfer of terminalTransfers) {
      cancelRuntimeTransfer(state, transfer.id);
    }

    expect(terminalTransfers.map(snapshotTransfer)).toEqual(snapshots);
    expect(state.emit).not.toHaveBeenCalled();
  });
});
