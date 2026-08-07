/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { OperationId, TransferId } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

type CancelTransfer = BuckyApi["cancelTransfer"];

describe("transfer drawer cancel transfer actions flow", () => {
  installAppTestHooks();

  it("offers cancel actions for queued and running transfers", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_queued" as TransferId,
          operationId: "op_queued" as OperationId,
          kind: "download",
          status: "queued",
          connectionId,
          bucket: "example-backups",
          key: "queued-object.bin",
          bytesDone: 0,
          attempts: 0,
          message: "Queued.",
        },
        {
          id: "transfer_running" as TransferId,
          operationId: "op_running" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "running-object.bin",
          bytesDone: 1024,
          bytesTotal: 4096,
          attempts: 1,
          message: "Downloading.",
        },
      ],
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Cancel transfer queued-object.bin"));
    await user.click(screen.getByLabelText("Cancel transfer running-object.bin"));

    expect(api.cancelTransfer).toHaveBeenCalledWith("transfer_queued");
    expect(api.cancelTransfer).toHaveBeenCalledWith("transfer_running");
  });

  it("surfaces failed transfer cancellation actions in the browser status", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_cancel_failed" as TransferId,
          operationId: "op_cancel_failed" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "running-object.bin",
          bytesDone: 1024,
          bytesTotal: 4096,
          attempts: 1,
          message: "Downloading.",
        },
      ],
      api: {
        cancelTransfer: vi.fn<CancelTransfer>(async () => {
          throw new Error("Cancel context expired.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Cancel transfer running-object.bin"));

      expect(api.cancelTransfer).toHaveBeenCalledWith("transfer_cancel_failed");
      expect(
        await screen.findByText("Cancel transfer failed: Cancel context expired."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
