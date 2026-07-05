import { vi } from "vitest";
import type { OperationId, OperationReport, TransferId } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createTransferActivityActions,
  type TransferActivityActionApi,
  type TransferActivityClipboard,
} from "./transferActivityActionRunner.js";

export const transferId = "transfer-1" as TransferId;
export const operationId = "operation-1" as OperationId;

export function createTransferActivityActionHarness(
  options: {
    api?: Partial<TransferActivityActionApi>;
    clipboard?: TransferActivityClipboard;
    page?: ObjectPageState;
  } = {},
) {
  const api = {
    cancelOperation: vi.fn<TransferActivityActionApi["cancelOperation"]>(async () => undefined),
    cancelTransfer: vi.fn<TransferActivityActionApi["cancelTransfer"]>(async () => undefined),
    openPath: vi.fn<TransferActivityActionApi["openPath"]>(async () => undefined),
    retryOperation: vi.fn<TransferActivityActionApi["retryOperation"]>(async () =>
      operationReport(),
    ),
    retryTransfer: vi.fn<TransferActivityActionApi["retryTransfer"]>(async () => operationReport()),
    revealPath: vi.fn<TransferActivityActionApi["revealPath"]>(async () => undefined),
    ...options.api,
  };
  const clipboard =
    options.clipboard ??
    ({
      writeText: vi.fn<TransferActivityClipboard["writeText"]>(async () => undefined),
    } satisfies TransferActivityClipboard);
  let page = options.page ?? objectPage();
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createTransferActivityActions({
    api,
    clipboard,
    setObjectPage,
  });

  return {
    actions,
    api,
    clipboard,
    get page() {
      return page;
    },
    setObjectPage,
  };
}

export async function flushTransferActivityActions(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

export function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:manifest.json",
        type: "object",
        key: "manifest.json",
        displayName: "manifest.json",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Loaded manifest.",
    fullyLoaded: true,
  };
}

function operationReport(): OperationReport {
  return {
    id: operationId,
    kind: "download",
    status: "queued",
    createdAt: "2026-06-21T12:00:00.000Z",
    updatedAt: "2026-06-21T12:00:00.000Z",
    summary: "Retry queued.",
    itemCount: 1,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
