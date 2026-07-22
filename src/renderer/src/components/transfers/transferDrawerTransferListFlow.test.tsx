/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { OperationId, RendererSnapshot, TransferId } from "../../../../shared/types.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("transfer drawer transfer list flow", () => {
  installAppTestHooks();

  it("renders transfer statuses as visible labels", async () => {
    await renderWithMockApi({
      transfers: [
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
        {
          id: "transfer_unknown_size" as TransferId,
          operationId: "op_unknown_size" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "unknown-size.bin",
          bytesDone: 512,
          attempts: 1,
          message: "Resolving size.",
        },
        {
          id: "transfer_upload_unknown_size" as TransferId,
          operationId: "op_upload_unknown_size" as OperationId,
          kind: "upload",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "uploading-object.bin",
          bytesDone: 768,
          attempts: 1,
          message: "Streaming upload.",
        },
        {
          id: "transfer_failed" as TransferId,
          operationId: "op_failed" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "example-backups",
          key: "failed-object.bin",
          destination: "/tmp/default-downloads/failed-object.bin",
          bytesDone: 3,
          bytesTotal: 5,
          attempts: 1,
          message: "Network dropped.",
        },
        {
          id: "transfer_done" as TransferId,
          operationId: "op_done" as OperationId,
          kind: "download",
          status: "succeeded",
          connectionId,
          bucket: "example-backups",
          key: "done-object.bin",
          destination: "/tmp/default-downloads/done-object.bin",
          bytesDone: 2048,
          bytesTotal: 2048,
          attempts: 1,
          message: "Download complete.",
        },
        {
          id: "transfer_no_message" as TransferId,
          operationId: "op_no_message" as OperationId,
          kind: "download",
          status: "queued",
          connectionId,
          bucket: "example-backups",
          key: "no-message.bin",
          bytesDone: 0,
          attempts: 0,
          message: "",
        },
      ],
    });

    await screen.findByText("running-object.bin");
    const transferList = document.querySelector(".transfer-list");
    expect(transferList).toBeInstanceOf(HTMLElement);
    const transferView = within(transferList as HTMLElement);

    expect(transferList?.querySelector('[data-slot="item-group"]')).toBeInTheDocument();
    expect(transferView.getAllByRole("listitem")).toHaveLength(6);
    expect(transferView.getByText(/Running .* Downloading\./u)).toBeInTheDocument();
    expect(
      transferView.getByRole("progressbar", {
        name: "Transfer progress for running-object.bin",
      }),
    ).toHaveAttribute("aria-valuenow", "25");
    expect(
      transferView.queryByRole("progressbar", {
        name: "Transfer progress for unknown-size.bin",
      }),
    ).not.toBeInTheDocument();
    expect(
      transferView.getByText(/Running .* 512 B downloaded .* Resolving size\./u),
    ).toBeInTheDocument();
    expect(
      transferView.getByText(/Running .* 768 B uploaded .* Streaming upload\./u),
    ).toBeInTheDocument();
    expect(transferView.queryByText(/512 B \/ -/u)).not.toBeInTheDocument();
    expect(transferView.getByText(/Failed .* Network dropped\./u)).toBeInTheDocument();
    expect(transferView.getByText(/Succeeded .* Download complete\./u)).toBeInTheDocument();
    expect(transferView.getByText("Queued · 0 B downloaded")).toBeInTheDocument();
  });

  it("indicates when additional transfers are hidden", async () => {
    const transfers: RendererSnapshot["transfers"] = Array.from({ length: 10 }, (_, index) => ({
      id: `transfer_overflow_${index}` as TransferId,
      operationId: "op_overflow" as OperationId,
      kind: "download",
      status: "queued",
      connectionId,
      bucket: "example-backups",
      key: `queued-object-${index + 1}.bin`,
      bytesDone: 0,
      attempts: 0,
      message: "Queued.",
    }));
    await renderWithMockApi({ transfers });

    expect(await screen.findByText("queued-object-1.bin")).toBeInTheDocument();
    const transferList = document.querySelector(".transfer-list");
    expect(transferList).toBeInstanceOf(HTMLElement);
    const transferView = within(transferList as HTMLElement);

    expect(transferView.getByText("queued-object-1.bin")).toBeInTheDocument();
    expect(transferView.getByText("queued-object-8.bin")).toBeInTheDocument();
    expect(transferView.queryByText("queued-object-9.bin")).not.toBeInTheDocument();
    expect(transferView.queryByText("queued-object-10.bin")).not.toBeInTheDocument();
    expect(transferView.getByText("2 more transfer(s)")).toHaveAttribute("data-slot", "badge");
  });
});
