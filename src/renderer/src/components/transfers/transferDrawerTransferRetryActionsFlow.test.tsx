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

type RetryTransfer = BuckyApi["retryTransfer"];

describe("transfer drawer retry transfer actions flow", () => {
  installAppTestHooks();

  it("offers failed download retry actions", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_failed" as TransferId,
          operationId: "op_failed" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3,
          bytesTotal: 5,
          attempts: 1,
          message: "Network dropped.",
        },
      ],
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Retry manifest.json"));

    expect(api.retryTransfer).toHaveBeenCalledWith("transfer_failed");
  });

  it("surfaces failed download retry actions in the browser status", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_retry_failed" as TransferId,
          operationId: "op_retry_failed" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3,
          bytesTotal: 5,
          attempts: 1,
          message: "Network dropped.",
        },
      ],
      api: {
        retryTransfer: vi.fn<RetryTransfer>(async () => {
          throw new Error("Partial file missing.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Retry manifest.json"));

      expect(api.retryTransfer).toHaveBeenCalledWith("transfer_retry_failed");
      expect(
        await screen.findByText("Retry transfer failed: Partial file missing."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
