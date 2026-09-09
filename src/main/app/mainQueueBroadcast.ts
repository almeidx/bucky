import type {
  AppState,
  IpcEvents,
  OperationId,
  OperationReport,
  TransferItem,
} from "../../shared/types.js";
import { warnBestEffort, type WarningLogger } from "../logging/logger.js";
import type { OperationQueueChange } from "../operations/operationQueueRuntime.js";
import {
  mergeRecentReports,
  operationReportsEqual,
  reportDrawerItems,
} from "../reports/reportPersistence.js";
import { redactText } from "../security/redaction.js";

type ChangeListener = (change?: OperationQueueChange) => void;

const PROGRESS_BROADCAST_INTERVAL_MS = 100;

export type MainIpcSender = <TName extends keyof IpcEvents>(
  channel: TName,
  payload: IpcEvents[TName],
) => void;

export interface QueueBroadcastQueue {
  readonly transfers: TransferItem[];
  readonly reports: OperationReport[];
  onChange(listener: ChangeListener): () => void;
  pruneReportArchives?(retainedIds: ReadonlySet<OperationId>): void;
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reportsChanged = false;
  let drawerReports: OperationReport[] | undefined;
  let disposed = false;
  let persisting = false;
  let persistencePending = false;

  const publishReports = () => {
    if (reportsChanged || !drawerReports) {
      drawerReports = reportDrawerItems(queue.reports, stateStore.snapshot.recentReports);
      reportsChanged = false;
    } else {
      // Byte progress changes the live summary, but not the sanitized detail preview.
      const liveReports = new Map(queue.reports.map((report) => [report.id, report]));
      drawerReports = drawerReports.map((report) => {
        const liveReport = liveReports.get(report.id);
        return liveReport
          ? { ...report, summary: redactText(liveReport.summary), updatedAt: liveReport.updatedAt }
          : report;
      });
    }
    send("reports:changed", drawerReports);
  };

  const publish = () => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
    send("transfers:changed", queue.transfers);
    publishReports();
  };

  const persistReports = async () => {
    if (persisting) return;
    persisting = true;
    try {
      // Terminal events during a write request one subsequent snapshot, not another writer.
      while (persistencePending && !disposed) {
        persistencePending = false;
        const nextRecentReports = mergeRecentReports(
          queue.reports,
          stateStore.snapshot.recentReports,
        );
        if (operationReportsEqual(nextRecentReports, stateStore.snapshot.recentReports)) continue;
        try {
          const state = await stateStore.setRecentReports(nextRecentReports);
          if (disposed) return;
          queue.pruneReportArchives?.(
            new Set([...queue.reports, ...state.recentReports].map((report) => report.id)),
          );
          send("state:changed", state);
          reportsChanged = true;
          publishReports();
        } catch (error) {
          warnBestEffort(logger, "Failed to persist recent operation reports", error);
        }
      }
    } finally {
      persisting = false;
    }
  };

  const unsubscribe = queue.onChange((change = "change") => {
    if (disposed) return;
    reportsChanged ||= change !== "progress";
    if (change === "terminal") {
      persistencePending = true;
      void persistReports();
      publish();
    } else if (!timer) {
      timer = setTimeout(() => {
        try {
          publish();
        } catch (error) {
          warnBestEffort(logger, "Failed to broadcast operation queue progress", error);
        }
      }, PROGRESS_BROADCAST_INTERVAL_MS);
      timer.unref();
    }
  });

  return () => {
    disposed = true;
    unsubscribe();
    if (timer) clearTimeout(timer);
  };
}
