import { describe, expect, it, vi } from "vitest";
import type { TransferActivityActionApi } from "./transferActivityActionRunner.js";
import {
  createTransferActivityActionHarness,
  flushTransferActivityActions,
  objectPage,
  operationId,
  transferId,
} from "./transferActivityActionRunnerTestHelpers.js";

describe("transferActivityActionRunner remote actions", () => {
  it("dispatches transfer and operation cancel/retry actions", async () => {
    const harness = createTransferActivityActionHarness();

    harness.actions.onCancel(transferId);
    harness.actions.onRetry(transferId);
    harness.actions.onCancelOperation(operationId);
    harness.actions.onRetryOperation(operationId);
    await flushTransferActivityActions();

    expect(harness.api.cancelTransfer).toHaveBeenCalledWith(transferId);
    expect(harness.api.retryTransfer).toHaveBeenCalledWith(transferId);
    expect(harness.api.cancelOperation).toHaveBeenCalledWith(operationId);
    expect(harness.api.retryOperation).toHaveBeenCalledWith(operationId);
    expect(harness.page).toEqual(objectPage());
  });

  it("records transfer action failures on the current object page", async () => {
    const harness = createTransferActivityActionHarness({
      api: {
        cancelTransfer: vi.fn<TransferActivityActionApi["cancelTransfer"]>(async () => {
          throw new Error("Cancel expired.");
        }),
      },
    });

    harness.actions.onCancel(transferId);
    await flushTransferActivityActions();

    expect(harness.page).toEqual({
      ...objectPage(),
      status: "Cancel transfer failed: Cancel expired.",
    });
  });

  it("ignores duplicate remote actions while the first request is pending", async () => {
    let finishCancel: (() => void) | undefined;
    const cancelTransfer = vi.fn<TransferActivityActionApi["cancelTransfer"]>(
      () =>
        new Promise<void>((resolve) => {
          finishCancel = resolve;
        }),
    );
    const harness = createTransferActivityActionHarness({ api: { cancelTransfer } });

    harness.actions.onCancel(transferId);
    harness.actions.onCancel(transferId);

    expect(cancelTransfer).toHaveBeenCalledOnce();

    finishCancel?.();
    await flushTransferActivityActions();
    harness.actions.onCancel(transferId);

    expect(cancelTransfer).toHaveBeenCalledTimes(2);
  });
});
