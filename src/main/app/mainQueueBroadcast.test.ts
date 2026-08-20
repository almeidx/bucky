import { describe, expect, it, vi } from "vitest";
import { defaultState } from "../../shared/modelDefaults.js";
import type {
  AppState,
  ConnectionId,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../shared/types.js";
import {
  installQueueBroadcast,
  type MainIpcSender,
  type QueueBroadcastQueue,
} from "./mainQueueBroadcast.js";

describe("main queue broadcast", () => {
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
    queue.emitChange();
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
    queue.emitChange();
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
    queue.emitChange();
    await settlePromises();

    expect(logger.warn).toHaveBeenCalledWith("Failed to persist recent operation reports", error);
  });
});

function createQueue(
  transfers: TransferItem[],
  reports: OperationReport[],
): QueueBroadcastQueue & { emitChange(): void } {
  let listener: (() => void) | undefined;
  return {
    transfers,
    reports,
    onChange: vi.fn<(nextListener: () => void) => () => void>((nextListener) => {
      listener = nextListener;
      return vi.fn<() => void>();
    }),
    emitChange: () => listener?.(),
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
