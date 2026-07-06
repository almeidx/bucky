import { describe, expect, it, vi } from "vitest";
import type {
  ConnectionId,
  OperationDetail,
  OperationReport,
  ObjectRow,
} from "../../shared/types.js";
import type { DeleteInput } from "./operationQueueInputs.js";
import {
  runDeleteOperation,
  successfulDeleteOutcomes,
  type DeleteOperationHost,
} from "./operationQueueDeleteRunner.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

describe("operationQueueDeleteRunner", () => {
  it("creates successful fallback outcomes for providers that omit delete details", () => {
    expect(successfulDeleteOutcomes(["a.txt", "b.txt"])).toEqual([
      { key: "a.txt", status: "succeeded", message: "Deleted current version." },
      { key: "b.txt", status: "succeeded", message: "Deleted current version." },
    ]);
  });

  it("deletes direct and recursively listed keys in batches", async () => {
    const report = makeReport();
    const host = makeHost({
      adapter: makeAdapter({
        listObjectsRecursive: vi.fn<S3Adapter["listObjectsRecursive"]>(async function* () {
          yield { key: "prefix/a.txt", type: "object" } as ObjectRow;
          yield { key: "prefix/b.txt", type: "object" } as ObjectRow;
        }) as S3Adapter["listObjectsRecursive"],
        deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async (_connectionId, _bucket, keys) =>
          successfulDeleteOutcomes(keys),
        ) as S3Adapter["deleteObjects"],
      }),
    });

    await runDeleteOperation(
      host,
      report,
      makeInput({ keys: ["root.txt"], prefixes: ["prefix/"] }),
    );

    expect(host.adapter.listObjectsRecursive).toHaveBeenCalledWith(
      "conn",
      "bucket",
      "prefix/",
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(host.adapter.deleteObjects).toHaveBeenCalledWith(
      "conn",
      "bucket",
      ["root.txt", "prefix/a.txt", "prefix/b.txt"],
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
    expect(report.details.map((detail) => detail.key)).toEqual([
      "root.txt",
      "prefix/a.txt",
      "prefix/b.txt",
    ]);
    expect(host.finishReport).toHaveBeenCalledWith(report, { canceled: false });
  });

  it("records failed details when a delete batch rejects", async () => {
    const report = makeReport();
    const host = makeHost({
      adapter: makeAdapter({
        deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async () => {
          throw new Error("provider denied");
        }) as S3Adapter["deleteObjects"],
      }),
    });

    await runDeleteOperation(host, report, makeInput({ keys: ["blocked.txt"] }));

    expect(report.details[0]).toEqual(
      expect.objectContaining({
        key: "blocked.txt",
        status: "failed",
        message: "provider denied",
      }),
    );
    expect(host.finishReport).toHaveBeenCalledWith(report, { canceled: false });
  });
});

function makeInput(overrides: Partial<DeleteInput> = {}): DeleteInput {
  return {
    connectionId: "conn" as ConnectionId,
    bucket: "bucket",
    keys: [],
    prefixes: [],
    ...overrides,
  };
}

function makeReport(): OperationReport {
  return {
    id: "op_delete" as OperationReport["id"],
    kind: "delete",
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

function makeHost(
  overrides: Partial<DeleteOperationHost> = {},
  signal = new AbortController().signal,
): DeleteOperationHost {
  const runLimited = vi.fn<DeleteOperationHost["runLimited"]>(
    async <T>(_connectionId: ConnectionId, fn: () => Promise<T>): Promise<T> => fn(),
  ) as unknown as DeleteOperationHost["runLimited"];
  return {
    operationSignal: vi.fn<DeleteOperationHost["operationSignal"]>(() => signal),
    markReportRunning: vi.fn<DeleteOperationHost["markReportRunning"]>((report) => {
      report.status = "running";
    }),
    updateReportSummary: vi.fn<DeleteOperationHost["updateReportSummary"]>((report, summary) => {
      report.summary = summary;
    }),
    runLimited,
    addReportDetail: vi.fn<DeleteOperationHost["addReportDetail"]>(
      (report, detail: OperationDetail) => {
        report.details.push(detail);
        report.itemCount = report.details.length;
        report.succeeded = report.details.filter((item) => item.status === "succeeded").length;
        report.failed = report.details.filter((item) => item.status === "failed").length;
        report.canceled = report.details.filter((item) => item.status === "canceled").length;
      },
    ),
    finishReport: vi.fn<DeleteOperationHost["finishReport"]>((report, options) => {
      report.status = options?.canceled ? "canceled" : "succeeded";
    }),
    failReport: vi.fn<DeleteOperationHost["failReport"]>((report) => {
      report.status = "failed";
    }),
    adapter: makeAdapter(),
    ...overrides,
  };
}

function makeAdapter(overrides: Partial<S3Adapter> = {}): DeleteOperationHost["adapter"] {
  return {
    deleteObjects: vi.fn<S3Adapter["deleteObjects"]>(async (_connectionId, _bucket, keys) =>
      successfulDeleteOutcomes(keys),
    ) as S3Adapter["deleteObjects"],
    listObjectsRecursive: vi.fn<S3Adapter["listObjectsRecursive"]>(
      async function* () {},
    ) as S3Adapter["listObjectsRecursive"],
    ...overrides,
  };
}
