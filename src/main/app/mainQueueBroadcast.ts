import type { AppState, IpcEvents, OperationReport, TransferItem } from "../../shared/types.js";
import { warnBestEffort, type WarningLogger } from "../logging/logger.js";
import {
  mergeRecentReports,
  operationReportsEqual,
  reportDrawerItems,
} from "../reports/reportPersistence.js";

type ChangeListener = () => void;

export type MainIpcSender = <TName extends keyof IpcEvents>(
  channel: TName,
  payload: IpcEvents[TName],
) => void;

export interface QueueBroadcastQueue {
  readonly transfers: TransferItem[];
  readonly reports: OperationReport[];
  onChange(listener: ChangeListener): () => void;
}

export interface QueueBroadcastStateStore {
  readonly snapshot: Pick<AppState, "recentReports">;
  setRecentReports(reports: OperationReport[]): Promise<AppState>;
}

export interface QueueBroadcastOptions {
  queue: QueueBroadcastQueue;
  stateStore: QueueBroadcastStateStore;
  logger: WarningLogger;
  send: MainIpcSender;
}

export function installQueueBroadcast(options: QueueBroadcastOptions): () => void {
  const { queue, stateStore, logger, send } = options;
  return queue.onChange(() => {
    const currentRecentReports = stateStore.snapshot.recentReports;
    send("transfers:changed", queue.transfers);
    send("reports:changed", reportDrawerItems(queue.reports, currentRecentReports));
    const nextRecentReports = mergeRecentReports(queue.reports, currentRecentReports);
    if (operationReportsEqual(nextRecentReports, stateStore.snapshot.recentReports)) {
      return;
    }
    void stateStore
      .setRecentReports(nextRecentReports)
      .then((state) => {
        send("state:changed", state);
        send("reports:changed", reportDrawerItems(queue.reports, state.recentReports));
      })
      .catch((error) => {
        warnBestEffort(logger, "Failed to persist recent operation reports", error);
      });
  });
}
