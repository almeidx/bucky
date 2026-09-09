import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultState } from "../../shared/modelDefaults.js";
import type {
  AppState,
  ConnectionId,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../shared/types.js";
import type { OperationQueueChange } from "../operations/operationQueueRuntime.js";
import {
  installQueueBroadcast,
  type MainIpcSender,
  type QueueBroadcastQueue,
} from "./mainQueueBroadcast.js";

describe("main queue broadcast", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("broadcasts live queue state and persists changed recent reports", async () => {
    const report = makeReport("op_done", "succeeded");
    const transfer = makeTransfer(report.id);
    const queue = createQueue([transfer], [report]);
    const stateStore = createStateStore([]);
    const sends: Array<[string, unknown]> = [];

    installQueueBroadcast({
      queue,
      stateStore,
      logger: { warn: vi.fn<(message: string, detail?: unknown) => void>() },
      send: collectSends(sends),
    });
    queue.emitChange("terminal");
    await settlePromises();

    expect(sends).toEqual([
      ["transfers:changed", [transfer]],
      ["reports:changed", [report]],
      ["state:changed", expect.objectContaining({ recentReports: [report] })],
      ["reports:changed", [report]],
    ]);
    expect(stateStore.setRecentReports).toHaveBeenCalledWith([report]);
  });

  it("skips recent-report persistence when the merged state is unchanged", async () => {
    const report = makeReport("op_existing", "succeeded");
    const queue = createQueue([], [report]);
    const stateStore = createStateStore([report]);
    const sends: Array<[string, unknown]> = [];

    installQueueBroadcast({
      queue,
      stateStore,
      logger: { warn: vi.fn<(message: string, detail?: unknown) => void>() },
      send: collectSends(sends),
    });
    queue.emitChange("terminal");
    await settlePromises();

    expect(sends).toEqual([
      ["transfers:changed", []],
      ["reports:changed", [report]],
    ]);
    expect(stateStore.setRecentReports).not.toHaveBeenCalled();
  });

  it("logs recent-report persistence failures without interrupting queue broadcasts", async () => {
    const error = new Error("state write failed");
    const report = makeReport("op_failed_persist", "failed");
    const queue = createQueue([], [report]);
    const stateStore = createStateStore([]);
    stateStore.setRecentReports.mockRejectedValueOnce(error);
    const logger = { warn: vi.fn<(message: string, detail?: unknown) => void>() };

    installQueueBroadcast({
      queue,
      stateStore,
      logger,
      send: collectSends([]),
    });
    queue.emitChange("terminal");
    await settlePromises();

    expect(logger.warn).toHaveBeenCalledWith("Failed to persist recent operation reports", error);
  });

  it("limits 100,000 progress callbacks to ten snapshots per second without rereading details", () => {
    vi.useFakeTimers();
    const report = makeReport("op_large_download", "running");
    const details = vi.fn<() => OperationReport["details"]>(() => []);
    Object.defineProperty(report, "details", { get: details });
    const transfer = { ...makeTransfer(report.id), status: "running" as const };
    const queue = createQueue([transfer], [report]);
    const stateStore = createStateStore([]);
    const sends: Array<[string, unknown]> = [];
    const dispose = installQueueBroadcast({
      queue,
      stateStore,
      logger: { warn: vi.fn<(...args: unknown[]) => void>() },
      send: collectSends(sends),
    });

    queue.emitChange();
    vi.advanceTimersByTime(100);
    expect(details).toHaveBeenCalled();
    details.mockClear();
    sends.length = 0;

    for (let tick = 0; tick < 10; tick += 1) {
      for (let callback = 0; callback < 10_000; callback += 1) {
        transfer.bytesDone += 1;
        report.summary = `Downloaded ${transfer.bytesDone} bytes; X-Amz-Signature=secret`;
        queue.emitChange("progress");
      }
      expect(sends).toHaveLength(tick * 2);
      vi.advanceTimersByTime(100);
    }

    expect(sends.filter(([channel]) => channel === "transfers:changed")).toHaveLength(10);
    expect(sends.filter(([channel]) => channel === "reports:changed")).toHaveLength(10);
    expect(details).not.toHaveBeenCalled();
    expect(stateStore.setRecentReports).not.toHaveBeenCalled();
    expect(sends.at(-2)?.[1]).toEqual([expect.objectContaining({ bytesDone: 100_001 })]);
    expect(sends.at(-1)?.[1]).toEqual([
      expect.objectContaining({ summary: "Downloaded 100001 bytes; X-Amz-Signature=[REDACTED]" }),
    ]);
    dispose();
  });

  it("coalesces queued-work discovery and publishes the latest report counters", () => {
    vi.useFakeTimers();
    const report = makeReport("op_large_upload", "running");
    const queue = createQueue([], [report]);
    const stateStore = createStateStore([]);
    const sends: Array<[string, unknown]> = [];
    const dispose = installQueueBroadcast({
      queue,
      stateStore,
      logger: { warn: vi.fn<(...args: unknown[]) => void>() },
      send: collectSends(sends),
    });

    for (let discovered = 1; discovered <= 10_000; discovered += 1) {
      report.itemCount = discovered;
      queue.emitChange();
    }
    vi.advanceTimersByTime(99);
    expect(sends).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(sends).toEqual([
      ["transfers:changed", []],
      ["reports:changed", [expect.objectContaining({ itemCount: 10_000 })]],
    ]);
    expect(stateStore.setRecentReports).not.toHaveBeenCalled();
    dispose();
  });

  it.each(["succeeded", "failed", "canceled"] as const)(
    "flushes %s state immediately and removes the pending progress timer",
    async (status) => {
      vi.useFakeTimers();
      const report = makeReport("op_terminal", "running");
      const transfer = { ...makeTransfer(report.id), status: "running" as TransferItem["status"] };
      const queue = createQueue([transfer], [report]);
      const stateStore = createStateStore([]);
      const sends: Array<[string, unknown]> = [];
      const dispose = installQueueBroadcast({
        queue,
        stateStore,
        logger: { warn: vi.fn<(...args: unknown[]) => void>() },
        send: collectSends(sends),
      });

      queue.emitChange("progress");
      report.status = status;
      transfer.status = status;
      queue.emitChange("terminal");
      expect(sends.slice(0, 2)).toEqual([
        ["transfers:changed", [expect.objectContaining({ status })]],
        ["reports:changed", [expect.objectContaining({ status })]],
      ]);
      await settlePromises();
      expect(stateStore.setRecentReports).toHaveBeenCalledOnce();
      vi.advanceTimersByTime(100);
      expect(sends.filter(([channel]) => channel === "transfers:changed")).toHaveLength(1);
      dispose();
    },
  );

  it("keeps one report write in flight and coalesces subsequent terminal snapshots", async () => {
    const queue = createQueue([], [makeReport("op_first", "succeeded")]);
    const stateStore = createStateStore([]);
    const firstWrite = Promise.withResolvers<AppState>();
    stateStore.setRecentReports.mockImplementationOnce(() => firstWrite.promise);
    const dispose = installQueueBroadcast({
      queue,
      stateStore,
      logger: { warn: vi.fn<(...args: unknown[]) => void>() },
      send: collectSends([]),
    });

    queue.emitChange("terminal");
    for (let completed = 0; completed < 100; completed += 1) {
      queue.reports.unshift(makeReport(`op_${completed}`, "succeeded"));
      queue.reports.splice(20);
      queue.emitChange("terminal");
    }
    expect(stateStore.setRecentReports).toHaveBeenCalledOnce();
    firstWrite.resolve(defaultState());
    await settlePromises();
    expect(stateStore.setRecentReports).toHaveBeenCalledTimes(2);
    expect(stateStore.snapshot.recentReports).toHaveLength(20);
    expect(stateStore.snapshot.recentReports[0]?.id).toBe("op_99");
    dispose();
  });

  it("cancels scheduled progress and stops publishing after disposal", async () => {
    vi.useFakeTimers();
    const queue = createQueue([], [makeReport("op_disposed", "succeeded")]);
    const stateStore = createStateStore([]);
    const write = Promise.withResolvers<AppState>();
    stateStore.setRecentReports.mockImplementationOnce(() => write.promise);
    const sends: Array<[string, unknown]> = [];
    const dispose = installQueueBroadcast({
      queue,
      stateStore,
      logger: { warn: vi.fn<(...args: unknown[]) => void>() },
      send: collectSends(sends),
    });
    queue.emitChange("terminal");
    queue.emitChange("progress");
    dispose();
    write.resolve(defaultState());
    await settlePromises();
    queue.emitChange();
    vi.advanceTimersByTime(100);
    expect(sends).toHaveLength(2);
  });

  it("logs a timed broadcast failure and continues publishing future progress", () => {
    vi.useFakeTimers();
    const error = new Error("renderer unavailable");
    const queue = createQueue([], []);
    const logger = { warn: vi.fn<(...args: unknown[]) => void>() };
    const send = vi.fn<MainIpcSender>();
    send.mockImplementationOnce(() => {
      throw error;
    });
    const dispose = installQueueBroadcast({
      queue,
      stateStore: createStateStore([]),
      logger,
      send,
    });

    queue.emitChange("progress");
    vi.advanceTimersByTime(100);
    expect(logger.warn).toHaveBeenCalledWith("Failed to broadcast operation queue progress", error);
    queue.emitChange("progress");
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledTimes(3);
    dispose();
  });
});

function createQueue(
  transfers: TransferItem[],
  reports: OperationReport[],
): QueueBroadcastQueue & { emitChange(change?: OperationQueueChange): void } {
  let listener: ((change?: OperationQueueChange) => void) | undefined;
  return {
    transfers,
    reports,
    onChange: vi.fn<(nextListener: (change?: OperationQueueChange) => void) => () => void>(
      (nextListener) => {
        listener = nextListener;
        return () => {
          listener = undefined;
        };
      },
    ),
    emitChange: (change) => listener?.(change),
  };
}

function createStateStore(recentReports: OperationReport[]): {
  readonly snapshot: Pick<AppState, "recentReports">;
  setRecentReports: ReturnType<typeof vi.fn<(reports: OperationReport[]) => Promise<AppState>>>;
} {
  let state = { ...defaultState(), recentReports };
  const setRecentReports = vi.fn<(reports: OperationReport[]) => Promise<AppState>>(
    async (reports) => {
      state = { ...state, recentReports: reports };
      return state;
    },
  );
  return {
    get snapshot() {
      return { recentReports: state.recentReports };
    },
    setRecentReports,
  };
}

function collectSends(sends: Array<[string, unknown]>): MainIpcSender {
  return (channel, payload) => {
    sends.push([channel, payload]);
  };
}

async function settlePromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function makeReport(id: string, status: OperationReport["status"]): OperationReport {
  return {
    id: id as OperationId,
    kind: "download",
    status,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:01.000Z",
    summary: `${id} ${status}`,
    itemCount: 0,
    succeeded: status === "succeeded" ? 1 : 0,
    failed: status === "failed" ? 1 : 0,
    canceled: status === "canceled" ? 1 : 0,
    details: [],
  };
}

function makeTransfer(operationId: OperationId): TransferItem {
  return {
    id: "transfer_1" as TransferId,
    operationId,
    kind: "download",
    status: "succeeded",
    connectionId: "conn_1" as ConnectionId,
    bucket: "bucket",
    key: "key.txt",
    bytesDone: 1,
    attempts: 1,
    message: "Downloaded.",
  };
}
