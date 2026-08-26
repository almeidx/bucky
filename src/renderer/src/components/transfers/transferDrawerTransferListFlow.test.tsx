/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { OperationId, RendererSnapshot, TransferId } from "../../../../shared/types.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("transfer drawer transfer list flow", () => {
  installAppTestHooks();

  it("renders transfer statuses as visible labels", async () => {
    const user = userEvent.setup();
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
    const transferLists = document.querySelectorAll(".transfer-list");
    expect(transferLists).toHaveLength(5);
    const transferView = within(
      within(screen.getByRole("region", { name: "Activity" })).getByRole("tabpanel"),
    );

    expect(transferLists[0]?.querySelector('[data-slot="item-group"]')).toBeInTheDocument();
    expect(transferView.getAllByRole("listitem")).toHaveLength(5);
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
    expect(transferView.queryByText(/Succeeded .* Download complete\./u)).not.toBeInTheDocument();
    expect(transferView.getByText("Queued · 0 B downloaded")).toBeInTheDocument();
    expect(screen.getByText("4 in progress · 1 needs attention")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /History/u }));
    expect(screen.getByText(/Succeeded .* Download complete\./u)).toBeInTheDocument();
  });

  it("keeps every queued transfer accessible in the active list", async () => {
    const transfers: RendererSnapshot["transfers"] = Array.from({ length: 105 }, (_, index) => ({
      id: `transfer_overflow_${index}` as TransferId,
      operationId: `op_overflow_${index}` as OperationId,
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
    const transferLists = document.querySelectorAll<HTMLElement>(".transfer-list");
    expect(transferLists).toHaveLength(105);
    const transferList = transferLists[0];
    expect(transferList).toBeInstanceOf(HTMLElement);
    const transferView = within(
      within(screen.getByRole("region", { name: "Activity" })).getByRole("tabpanel"),
    );

    expect(transferView.getByText("queued-object-1.bin")).toBeInTheDocument();
    expect(transferView.getByText("queued-object-8.bin")).toBeInTheDocument();
    expect(transferView.getByText("queued-object-105.bin")).toBeInTheDocument();
    expect(transferView.getAllByRole("listitem")).toHaveLength(105);
    expect(transferView.queryByText(/more transfer/u)).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Active, 105 activities" })).toContainHTML("99+");

    const scrollArea = (transferList as HTMLElement).closest<HTMLElement>(
      '[data-slot="scroll-area"]',
    );
    expect(scrollArea).toBeInTheDocument();
    const viewport = (scrollArea as HTMLElement).querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    expect(screen.getByRole("region", { name: "Activity" })).toHaveClass(
      "transfer-drawer",
      "min-h-0",
    );
    expect(viewport).toContainElement(transferList as HTMLElement);
    expect(viewport).toBeInstanceOf(HTMLElement);
    Object.defineProperties(viewport as HTMLElement, {
      clientHeight: { configurable: true, value: 200 },
      clientWidth: { configurable: true, value: 400 },
      scrollHeight: { configurable: true, value: 800 },
      scrollWidth: { configurable: true, value: 400 },
    });
    fireEvent.scroll(viewport as HTMLElement);
    await waitFor(() => {
      const verticalScrollbar = (scrollArea as HTMLElement).querySelector<HTMLElement>(
        '[data-slot="scroll-area-scrollbar"]',
      );
      expect(verticalScrollbar).toHaveAttribute("data-orientation", "vertical");
      expect(scrollArea).toContainElement(verticalScrollbar);
      expect(viewport).not.toContainElement(verticalScrollbar);
    });
  });
});
