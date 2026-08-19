import { describe, expect, it, vi } from "vitest";
import type {
  TransferActivityActionApi,
  TransferActivityClipboard,
} from "./transferActivityActionRunner.js";
import {
  createTransferActivityActionHarness,
  flushTransferActivityActions,
  objectPage,
  operationId,
  transferId,
} from "./transferActivityActionRunnerTestHelpers.js";

type Harness = ReturnType<typeof createTransferActivityActionHarness>;
type HarnessOptions = Parameters<typeof createTransferActivityActionHarness>[0];

const failureCases: {
  action: string;
  options: () => HarnessOptions;
  dispatch: (harness: Harness) => void;
  status: string;
}[] = [
  {
    action: "local path",
    options: () => ({
      clipboard: {
        writeText: vi.fn<TransferActivityClipboard["writeText"]>(async () => {
          throw new Error("Clipboard denied.");
        }),
      },
    }),
    dispatch: (harness) => harness.actions.onCopyPath("/tmp/downloads/manifest.json"),
    status: "Copy local path failed: Clipboard denied.",
  },
  {
    action: "transfer",
    options: () => ({
      api: {
        cancelTransfer: vi.fn<TransferActivityActionApi["cancelTransfer"]>(async () => {
          throw new Error("Cancel expired.");
        }),
      },
    }),
    dispatch: (harness) => harness.actions.onCancel(transferId),
    status: "Cancel transfer failed: Cancel expired.",
  },
];

describe("transferActivityActionRunner", () => {
  it("dispatches local path copy, open, and reveal actions", async () => {
    const harness = createTransferActivityActionHarness();

    harness.actions.onCopyPath("/tmp/downloads/manifest.json");
    harness.actions.onOpen("/tmp/downloads/manifest.json");
    harness.actions.onReveal("/tmp/downloads/manifest.json");
    await flushTransferActivityActions();

    expect(harness.clipboard.writeText).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.api.openPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.api.revealPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.page).toEqual(objectPage());
  });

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

  it.each(failureCases)(
    "records $action action failures on the current object page",
    async ({ options, dispatch, status }) => {
      const harness = createTransferActivityActionHarness(options());

      dispatch(harness);
      await flushTransferActivityActions();

      expect(harness.page).toEqual({ ...objectPage(), status });
    },
  );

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
