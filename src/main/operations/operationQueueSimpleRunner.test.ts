import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, OperationDetail, OperationReport } from "../../shared/types.js";
import {
  runSingleObjectOperation,
  type SingleObjectOperationHost,
} from "./operationQueueSimpleRunner.js";

describe("operationQueueSimpleRunner", () => {
  it("runs a single-object operation through the host limiter", async () => {
    const report = makeReport();
    const host = makeHost();
    await runSingleObjectOperation(host, {
      report,
      connectionId: "conn" as ConnectionId,
      key: "object.txt",
      run: async () => "Updated.",
    });

    expect(host.markReportRunning).toHaveBeenCalledWith(report);
    expect(host.runLimited).toHaveBeenCalledOnce();
    expect(report.details).toEqual([
      { key: "object.txt", status: "succeeded", message: "Updated." },
    ]);
    expect(host.finishReport).toHaveBeenCalledWith(report);
  });

  it("finishes canceled when the operation is already aborted", async () => {
    const report = makeReport();
    const abortController = new AbortController();
    abortController.abort();
    const host = makeHost(abortController.signal);
    const run = vi.fn<() => Promise<string>>(async () => "Updated.");

    await runSingleObjectOperation(host, {
      report,
      connectionId: "conn" as ConnectionId,
      key: "object.txt",
      run,
    });

    expect(run).not.toHaveBeenCalled();
    expect(report.details).toEqual([
      {
        key: "object.txt",
        status: "canceled",
        message: "Canceled before operation started.",
      },
    ]);
    expect(host.finishReport).toHaveBeenCalledWith(report, { canceled: true });
  });

  it("adds a failed detail before failing the report without double-counting", async () => {
    const report = makeReport();
    const host = makeHost();

    await runSingleObjectOperation(host, {
      report,
      connectionId: "conn" as ConnectionId,
      key: "object.txt",
      run: async () => {
        throw new Error("provider denied");
      },
    });

    expect(report.details[0]).toEqual(
      expect.objectContaining({
        key: "object.txt",
        status: "failed",
        message: "provider denied",
      }),
    );
    expect(host.failReport).toHaveBeenCalledWith(
      report,
      expect.objectContaining({ message: "provider denied" }),
      { countFailure: false },
    );
  });
});

function makeReport(): OperationReport {
  return {
    id: "op_test" as OperationReport["id"],
    kind: "tag-edit",
    status: "queued",
    createdAt: "2026-06-30T00:00:00.000Z",
    updatedAt: "2026-06-30T00:00:00.000Z",
    summary: "Queued.",
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}

function makeHost(signal = new AbortController().signal): SingleObjectOperationHost {
  const runLimited = vi.fn<SingleObjectOperationHost["runLimited"]>(
    async <T>(_connectionId: ConnectionId, fn: () => Promise<T>): Promise<T> => fn(),
  ) as unknown as SingleObjectOperationHost["runLimited"];
  return {
    operationSignal: vi.fn<SingleObjectOperationHost["operationSignal"]>(() => signal),
    markReportRunning: vi.fn<SingleObjectOperationHost["markReportRunning"]>((report) => {
      report.status = "running";
    }),
    runLimited,
    addReportDetail: vi.fn<SingleObjectOperationHost["addReportDetail"]>(
      (report, detail: OperationDetail) => {
        report.details.push(detail);
      },
    ),
    finishReport: vi.fn<SingleObjectOperationHost["finishReport"]>((report, options) => {
      report.status = options?.canceled ? "canceled" : "succeeded";
    }),
    failReport: vi.fn<SingleObjectOperationHost["failReport"]>((report) => {
      report.status = "failed";
    }),
  };
}
