import { describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type {
  TransferActivityActionApi,
  TransferActivityClipboard,
} from "./transferActivityActionRunner.js";
import {
  createTransferActivityActionHarness,
  objectPage,
  operationId,
  transferId,
} from "./transferActivityActionRunnerTestHelpers.js";

type Harness = ReturnType<typeof createTransferActivityActionHarness>;
type HarnessOptions = Parameters<typeof createTransferActivityActionHarness>[0];

const failureCases: {
  action: string;
  options: () => HarnessOptions;
  dispatch: (harness: Harness) => Promise<void>;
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
    dispatch: (harness) => harness.actions.onCopyPath(transferId, "/tmp/downloads/manifest.json"),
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

    await Promise.all([
      harness.actions.onCopyPath(transferId, "/tmp/downloads/manifest.json"),
      harness.actions.onOpen(transferId, "/tmp/downloads/manifest.json"),
      harness.actions.onReveal(transferId, "/tmp/downloads/manifest.json"),
    ]);

    expect(harness.clipboard.writeText).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.api.openPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.api.revealPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
    expect(harness.page).toEqual(objectPage());
  });

  it("dispatches transfer and operation cancel/retry actions", async () => {
    const harness = createTransferActivityActionHarness();

    await Promise.all([
      harness.actions.onCancel(transferId),
      harness.actions.onRetry(transferId),
      harness.actions.onCancelOperation(operationId),
      harness.actions.onRetryOperation(operationId),
    ]);

    expect(harness.api.cancelTransfer).toHaveBeenCalledWith(transferId);
    expect(harness.api.retryTransfer).toHaveBeenCalledWith(transferId);
    expect(harness.api.cancelOperation).toHaveBeenCalledWith(operationId);
    expect(harness.api.retryOperation).toHaveBeenCalledWith(operationId);
    expect(harness.page).toEqual(objectPage());
  });

  it.each(failureCases)(
    "reports $action failures without changing the current object page",
    async ({ options, dispatch, status }) => {
      const harness = createTransferActivityActionHarness(options());
      const errorToast = vi.spyOn(toast, "error");

      await dispatch(harness);

      expect(errorToast).toHaveBeenCalledWith(status);
      expect(harness.page).toEqual(objectPage());
    },
  );

  it("ignores duplicate remote actions while the first request is pending", async () => {
    let finishCancel: (() => void) | undefined;
    const cancelTransfer = vi
      .fn<TransferActivityActionApi["cancelTransfer"]>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishCancel = resolve;
          }),
      )
      .mockResolvedValue(undefined);
    const harness = createTransferActivityActionHarness({ api: { cancelTransfer } });

    const firstCancel = harness.actions.onCancel(transferId);
    const duplicateCancel = harness.actions.onCancel(transferId);

    expect(cancelTransfer).toHaveBeenCalledOnce();
    expect(harness.actions.pendingActionKeys).toContain(`transfer:${transferId}:cancel`);

    finishCancel?.();
    await Promise.all([firstCancel, duplicateCancel]);
    await harness.actions.onCancel(transferId);

    expect(cancelTransfer).toHaveBeenCalledTimes(2);
    expect(harness.actions.pendingActionKeys).toHaveLength(0);
  });

  it("confirms copy success without announcing open or reveal success", async () => {
    const harness = createTransferActivityActionHarness();
    const successToast = vi.spyOn(toast, "success");

    await harness.actions.onCopyPath(transferId, "/tmp/downloads/manifest.json");
    await harness.actions.onOpen(transferId, "/tmp/downloads/manifest.json");
    await harness.actions.onReveal(transferId, "/tmp/downloads/manifest.json");

    expect(successToast).toHaveBeenCalledOnce();
    expect(successToast).toHaveBeenCalledWith("Local path copied");
  });
});
