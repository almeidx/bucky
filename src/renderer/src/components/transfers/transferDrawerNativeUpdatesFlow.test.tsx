/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OperationId, RendererSnapshot, TransferId } from "../../../../shared/types.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("transfer drawer native updates flow", () => {
  installAppTestHooks();

  it("updates active transfers from native transfer events and ignores late callbacks after cleanup", async () => {
    let pushTransfers: ((items: RendererSnapshot["transfers"]) => void) | undefined;
    const unsubscribeTransfers = vi.fn();
    const transfer: RendererSnapshot["transfers"][number] = {
      id: "transfer_event" as TransferId,
      operationId: "op_event" as OperationId,
      kind: "download",
      status: "running",
      connectionId,
      bucket: "example-backups",
      key: "event-object.bin",
      bytesDone: 128,
      bytesTotal: 256,
      attempts: 1,
      message: "Streaming from event.",
    };
    const { api } = await renderWithMockApi({
      transfers: [],
      api: {
        onTransfersChanged: vi.fn((callback) => {
          pushTransfers = callback;
          return unsubscribeTransfers;
        }),
      },
    });

    await waitFor(() => expect(api.onTransfersChanged).toHaveBeenCalledOnce());
    await act(async () => {
      pushTransfers?.([transfer]);
      await Promise.resolve();
    });

    expect(await screen.findByText("event-object.bin")).toBeInTheDocument();
    const { transferActivityStore } = await import("../../state/transferActivityStore.js");
    expect(transferActivityStore.state.transfers).toEqual([transfer]);

    cleanup();
    expect(unsubscribeTransfers).toHaveBeenCalledOnce();
    await act(async () => {
      pushTransfers?.([{ ...transfer, id: "transfer_late" as TransferId, key: "late-object.bin" }]);
      await Promise.resolve();
    });

    expect(transferActivityStore.state.transfers).toEqual([]);
  });
});
