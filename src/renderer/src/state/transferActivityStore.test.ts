import { afterEach, describe, expect, it } from "vitest";
import type {
  ConnectionId,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../../shared/types.js";
import {
  dismissWarning,
  resetTransferActivity,
  setReports,
  setTransfers,
  transferActivityStore,
} from "./transferActivityStore.js";

const transfer: TransferItem = {
  bytesDone: 0,
  bucket: "example-backups",
  connectionId: "connection-1" as ConnectionId,
  attempts: 0,
  id: "transfer-1" as TransferId,
  key: "object.txt",
  kind: "download",
  message: "Queued",
  operationId: "operation-1" as OperationId,
  status: "queued",
};

const report: OperationReport = {
  canceled: 0,
  createdAt: "2026-06-19T00:00:00.000Z",
  details: [],
  failed: 0,
  id: "report-1" as OperationId,
  itemCount: 1,
  kind: "download",
  status: "succeeded",
  succeeded: 1,
  summary: "Downloaded object.txt",
  updatedAt: "2026-06-19T00:00:00.000Z",
};

describe("transferActivityStore", () => {
  afterEach(() => {
    resetTransferActivity();
  });

  it("updates and resets transfer activity state", () => {
    setTransfers([transfer]);
    setReports([report]);
    dismissWarning("connection:demo:http");

    expect(transferActivityStore.state.transfers).toEqual([transfer]);
    expect(transferActivityStore.state.reports).toEqual([report]);
    expect(transferActivityStore.state.dismissedWarningKeys.has("connection:demo:http")).toBe(true);

    resetTransferActivity();

    expect(transferActivityStore.state).toMatchObject({
      reports: [],
      transfers: [],
    });
    expect(transferActivityStore.state.dismissedWarningKeys.size).toBe(0);
  });

  it("preserves existing reports when snapshot fallback reports arrive late", () => {
    setReports([report]);
    const fallbackReport = {
      ...report,
      id: "report-2" as OperationId,
      summary: "Restored report",
    };
    const previous = transferActivityStore.state;

    setReports((current) => (current.length > 0 ? current : [fallbackReport]));

    expect(transferActivityStore.state).toBe(previous);
    expect(transferActivityStore.state.reports).toEqual([report]);
  });

  it("preserves the current state object for duplicate warning dismissals", () => {
    dismissWarning("capability:demo");
    const previous = transferActivityStore.state;

    dismissWarning("capability:demo");

    expect(transferActivityStore.state).toBe(previous);
  });
});
