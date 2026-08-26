/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
  NormalizedError,
  OperationId,
  OperationKind,
  OperationStatus,
  TransferId,
  TransferItem,
} from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  operationReport,
  renderLiveOperationReports,
  renderRestoredOperationReports,
} from "./transferDrawerOperationActionsFlowTestHelpers.js";

function downloadTransfer(patch: Omit<Partial<TransferItem>, "id"> & { id: string }): TransferItem {
  return {
    operationId: `op_${patch.id}` as OperationId,
    kind: "download",
    status: "running",
    connectionId,
    bucket: "example-backups",
    key: "running-object.bin",
    bytesDone: 0,
    attempts: 1,
    message: "Downloading.",
    ...patch,
    id: patch.id as TransferId,
  };
}

const queuedDownload = (id: string): TransferItem =>
  downloadTransfer({
    id,
    status: "queued",
    key: "queued-object.bin",
    attempts: 0,
    message: "Queued.",
  });

const runningDownload = (id: string): TransferItem =>
  downloadTransfer({ id, bytesDone: 1024, bytesTotal: 4096 });

const failedDownload = (id: string): TransferItem =>
  downloadTransfer({
    id,
    status: "failed",
    key: "manifest.json",
    destination: "/tmp/default-downloads/manifest.json",
    bytesDone: 3,
    bytesTotal: 5,
    message: "Network dropped.",
  });

const canceledDownload = (id: string): TransferItem =>
  downloadTransfer({
    id,
    status: "canceled",
    key: "canceled-object.bin",
    bytesDone: 1024,
    bytesTotal: 4096,
    message: "Canceled.",
  });

const succeededDownload = (): TransferItem =>
  downloadTransfer({
    id: "transfer_done",
    status: "succeeded",
    key: "manifest.json",
    destination: "/tmp/default-downloads/manifest.json",
    bytesDone: 3481,
    bytesTotal: 3481,
    message: "Download complete.",
  });

interface TransferActionCase {
  action: string;
  method: "cancelTransfer" | "retryTransfer";
  transfers: () => TransferItem[];
  clicks: { label: string; id: string }[];
}

const transferActionCases: TransferActionCase[] = [
  {
    action: "cancel",
    method: "cancelTransfer",
    transfers: () => [queuedDownload("transfer_queued"), runningDownload("transfer_running")],
    clicks: [
      {
        label: "Cancel download of s3://example-backups/queued-object.bin from AWS",
        id: "transfer_queued",
      },
      {
        label: "Cancel download of s3://example-backups/running-object.bin from AWS",
        id: "transfer_running",
      },
    ],
  },
  {
    action: "retry",
    method: "retryTransfer",
    transfers: () => [failedDownload("transfer_failed")],
    clicks: [
      {
        label: "Retry download of s3://example-backups/manifest.json from AWS",
        id: "transfer_failed",
      },
    ],
  },
];

interface TransferFailureCase {
  action: string;
  method: "cancelTransfer" | "retryTransfer";
  id: string;
  label: string;
  status: string;
  transfer: () => TransferItem;
  failingApi: () => Partial<BuckyApi>;
}

const transferFailureCases: TransferFailureCase[] = [
  {
    action: "cancel",
    method: "cancelTransfer",
    id: "transfer_cancel_failed",
    label: "Cancel download of s3://example-backups/running-object.bin from AWS",
    status:
      "Cancel download of s3://example-backups/running-object.bin from AWS failed: Cancel context expired.",
    transfer: () => runningDownload("transfer_cancel_failed"),
    failingApi: () => ({
      cancelTransfer: vi.fn(async () => {
        throw new Error("Cancel context expired.");
      }),
    }),
  },
  {
    action: "retry",
    method: "retryTransfer",
    id: "transfer_retry_failed",
    label: "Retry download of s3://example-backups/manifest.json from AWS",
    status:
      "Retry download of s3://example-backups/manifest.json from AWS failed: Partial file missing.",
    transfer: () => failedDownload("transfer_retry_failed"),
    failingApi: () => ({
      retryTransfer: vi.fn(async () => {
        throw new Error("Partial file missing.");
      }),
    }),
  },
];

interface OperationCancelCase {
  id: string;
  kind: OperationKind;
  status: OperationStatus;
  summary: string;
  itemCount: number;
  succeeded: number;
  label: string;
}

const operationCancelCases: OperationCancelCase[] = [
  {
    id: "op_cancel_batch",
    kind: "delete",
    status: "running",
    summary: "Delete running: deleting 2 of 10 discovered object(s).",
    itemCount: 2,
    succeeded: 2,
    label: "Cancel delete report 1 of 1",
  },
  {
    id: "op_cancel_queued",
    kind: "tag-edit",
    status: "queued",
    summary: "Tag edit queued.",
    itemCount: 0,
    succeeded: 0,
    label: "Cancel tag edit report 1 of 1",
  },
];

describe("transfer drawer actions flow", () => {
  installAppTestHooks();

  it.each(transferActionCases)(
    "offers $action actions for eligible transfers",
    async ({ method, transfers, clicks }) => {
      const { api } = await renderWithMockApi({ transfers: transfers() });
      const user = userEvent.setup();

      await user.click(await screen.findByLabelText(clicks[0]!.label));
      for (const click of clicks.slice(1)) {
        await user.click(screen.getByLabelText(click.label));
      }

      for (const click of clicks) {
        expect(api[method]).toHaveBeenCalledWith(click.id);
      }
    },
  );

  it.each(transferFailureCases)(
    "surfaces failed transfer $action actions without overwriting browser status",
    async ({ method, id, label, status, transfer, failingApi }) => {
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown): void => {
        unhandled.push(reason);
      };
      const { api } = await renderWithMockApi({
        transfers: [transfer()],
        api: failingApi(),
      });
      const user = userEvent.setup();
      process.on("unhandledRejection", onUnhandled);
      try {
        const action = await screen.findByLabelText(label);
        const browserStatus = screen.getByLabelText("Browser status").textContent;
        await user.click(action);

        expect(api[method]).toHaveBeenCalledWith(id);
        expect(await screen.findByText(status)).toBeInTheDocument();
        expect(screen.getByLabelText("Browser status")).toHaveTextContent(browserStatus ?? "");
        await nextTick();
        expect(unhandled).toEqual([]);
      } finally {
        process.off("unhandledRejection", onUnhandled);
      }
    },
  );

  it("retries a canceled transfer from history", async () => {
    const { api } = await renderWithMockApi({
      transfers: [canceledDownload("transfer_canceled")],
    });
    const user = userEvent.setup();

    await user.click(
      await screen.findByLabelText(
        "Retry download of s3://example-backups/canceled-object.bin from AWS",
      ),
    );

    expect(api.retryTransfer).toHaveBeenCalledWith("transfer_canceled");
  });

  it.each(operationCancelCases)(
    "cancels a $status operation from the transfer drawer report",
    async ({ id, kind, status, summary, itemCount, succeeded, label }) => {
      const report = operationReport({
        id,
        kind,
        status,
        summary,
        itemCount,
        succeeded,
        failed: 0,
      });
      const { api } = await renderLiveOperationReports([report]);
      const user = userEvent.setup();

      await user.click(await screen.findByLabelText(label));

      expect(api.cancelOperation).toHaveBeenCalledWith(id);
    },
  );

  it("surfaces failed operation cancellation actions in the browser status", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const report = operationReport({
      id: "op_cancel_failed",
      kind: "delete",
      status: "running",
      summary: "Delete running: deleting 2 of 10 discovered object(s).",
      itemCount: 2,
      succeeded: 2,
      failed: 0,
    });
    const { api } = await renderLiveOperationReports([report], {
      cancelOperation: vi.fn(async () => {
        throw new Error("Cancel request rejected.");
      }),
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      const reportView = within(
        await screen.findByRole("article", { name: "Delete report 1 of 1, Running" }),
      );
      const cancel = await reportView.findByLabelText("Cancel delete report 1 of 1");
      await user.click(cancel);

      expect(api.cancelOperation).toHaveBeenCalledWith("op_cancel_failed");
      expect(
        await reportView.findByText("Cancel operation failed: Cancel request rejected."),
      ).toBeVisible();
      expect(screen.getAllByText("Cancel operation failed: Cancel request rejected.")).toHaveLength(
        2,
      );
      expect(document.activeElement).toBe(cancel);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("keeps a cancel control pending and restores focus when the report stops being cancelable", async () => {
    const request = Promise.withResolvers<void>();
    const report = operationReport({
      id: "op_cancel_pending",
      kind: "delete",
      status: "running",
      summary: "Delete running: deleting 1 of 2 discovered object(s).",
      itemCount: 1,
      succeeded: 1,
      failed: 0,
      details: [
        {
          key: "deleted.txt",
          status: "succeeded",
          message: "Delete request completed.",
        },
      ],
    });
    const cancelOperation = vi.fn<BuckyApi["cancelOperation"]>(() => request.promise);
    const { pushReports } = await renderLiveOperationReports([report], { cancelOperation });
    const user = userEvent.setup();
    const cancel = await screen.findByRole("button", { name: "Cancel delete report 1 of 1" });
    cancel.focus();

    await user.keyboard("{Enter}");

    const pending = await screen.findByRole("button", {
      name: "Canceling delete report 1 of 1",
    });
    expect(pending).toBe(cancel);
    expect(pending).toBeDisabled();
    expect(pending.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
    expect(document.activeElement).toBe(pending);
    await user.keyboard("{Enter}");
    expect(cancelOperation).toHaveBeenCalledOnce();

    act(() =>
      pushReports([
        {
          ...report,
          status: "canceling",
          summary: "Cancel requested.",
        },
      ]),
    );
    expect(screen.getByRole("button", { name: "Canceling delete report 1 of 1" })).toBeDisabled();
    await act(async () => request.resolve());

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Toggle delete report 1 of 1 details" }),
      ),
    );
    expect(screen.queryByLabelText("Canceling delete report 1 of 1")).not.toBeInTheDocument();
  });

  it("does not offer operation cancellation for canceling or terminal reports", async () => {
    const user = userEvent.setup();
    const reports = [
      operationReport({
        id: "op_canceling",
        kind: "delete",
        status: "canceling",
        summary: "Cancel requested.",
        itemCount: 2,
        succeeded: 1,
        failed: 0,
      }),
      operationReport({
        id: "op_succeeded",
        kind: "rename",
        status: "succeeded",
        summary: "rename finished: 1 succeeded, 0 failed, 0 canceled, 0 skipped.",
        succeeded: 1,
        failed: 0,
      }),
      operationReport({
        id: "op_failed",
        kind: "metadata-rewrite",
        status: "failed",
        summary: "metadata rewrite finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
      }),
    ];
    const { api } = await renderLiveOperationReports(reports);

    const deleteReport = await screen.findByRole("article", {
      name: "Delete report 1 of 2, Canceling",
    });
    const metadataRewriteReport = screen.getByRole("article", {
      name: "Metadata Rewrite report 2 of 2, Failed",
    });
    expect(
      within(deleteReport).getByText("Canceling", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(
      within(metadataRewriteReport).getByText("Failed", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(screen.queryByLabelText(/Cancel delete report/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Cancel rename report/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Cancel metadata rewrite report/u)).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /History/u }));
    const renameReport = screen.getByRole("article", {
      name: "Rename report 1 of 1, Succeeded",
    });
    expect(
      within(renameReport).getByText("Succeeded", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(screen.queryByLabelText(/Cancel rename report/u)).not.toBeInTheDocument();
    expect(api.cancelOperation).not.toHaveBeenCalled();
  });

  it("retries failed operation reports with live retry context", async () => {
    const report = operationReport({
      id: "op_retryable",
      kind: "rename",
      retryable: true,
      summary: "rename finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
      details: [
        {
          key: "old/source.txt",
          targetKey: "new/source.txt",
          status: "failed",
          message: "Access denied.",
        },
      ],
    });
    const { api } = await renderLiveOperationReports([report]);
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Retry rename report 1 of 1"));

    expect(api.retryOperation).toHaveBeenCalledWith("op_retryable");
  });

  it("surfaces failed operation retry actions in the browser status", async () => {
    const report = operationReport({
      id: "op_retry_failed",
      kind: "delete",
      retryable: true,
      summary: "delete finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
      details: [
        {
          key: "old/source.txt",
          status: "failed",
          message: "Delete failed.",
        },
      ],
    });
    const { api } = await renderLiveOperationReports([report], {
      retryOperation: vi.fn(async () => {
        throw new Error("Retry context expired.");
      }),
    });
    const user = userEvent.setup();

    const reportView = within(
      await screen.findByRole("article", { name: "Delete report 1 of 1, Failed" }),
    );
    const retry = await reportView.findByLabelText("Retry delete report 1 of 1");
    await user.click(retry);

    expect(api.retryOperation).toHaveBeenCalledWith("op_retry_failed");
    expect(
      await reportView.findByText("Retry operation failed: Retry context expired."),
    ).toBeVisible();
    expect(screen.getAllByText("Retry operation failed: Retry context expired.")).toHaveLength(2);
    expect(document.activeElement).toBe(retry);
  });

  it("keeps a retry control pending and restores focus when retry is accepted", async () => {
    const request = Promise.withResolvers<ReturnType<typeof operationReport>>();
    const report = operationReport({
      id: "op_retry_pending",
      kind: "rename",
      retryable: true,
      details: [
        {
          key: "old/source.txt",
          targetKey: "new/source.txt",
          status: "failed",
          message: "Access denied.",
        },
      ],
    });
    const retryOperation = vi.fn<BuckyApi["retryOperation"]>(() => request.promise);
    const { pushReports } = await renderLiveOperationReports([report], { retryOperation });
    const user = userEvent.setup();
    const retry = await screen.findByRole("button", { name: "Retry rename report 1 of 1" });
    retry.focus();

    await user.keyboard(" ");

    const pending = await screen.findByRole("button", {
      name: "Retrying rename report 1 of 1",
    });
    expect(pending).toBe(retry);
    expect(pending).toBeDisabled();
    expect(pending.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
    expect(document.activeElement).toBe(pending);
    await user.keyboard(" ");
    expect(retryOperation).toHaveBeenCalledOnce();

    act(() => pushReports([{ ...report, retryable: false }]));
    expect(screen.getByRole("button", { name: "Retrying rename report 1 of 1" })).toBeDisabled();
    await act(async () => request.resolve(operationReport({ id: "op_retry_replacement" })));

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Toggle rename report 1 of 1 details" }),
      ),
    );
    expect(screen.queryByLabelText("Retrying rename report 1 of 1")).not.toBeInTheDocument();
  });

  it("does not offer operation retry for restored reports without live retry context", async () => {
    const report = operationReport({
      id: "op_restored_failed",
      kind: "rename",
      summary: "rename finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
      details: [
        {
          key: "old/source.txt",
          targetKey: "new/source.txt",
          status: "failed",
          message: "Access denied.",
        },
      ],
    });

    await renderRestoredOperationReports([report]);

    const reportView = within(
      await screen.findByRole("article", { name: "Rename report 1 of 1, Failed" }),
    );
    expect(
      reportView.getByText("Failed", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(screen.queryByLabelText(/Retry rename report/u)).not.toBeInTheDocument();
    expect(
      reportView.getByText("1 item · 1 failed · Updated 2026-06-06 00:00:01 UTC"),
    ).toBeVisible();
  });

  it("offers direct Open and grouped secondary actions for completed downloads", async () => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const { api } = await renderWithMockApi({ transfers: [succeededDownload()] });
    const user = userEvent.setup();

    const openLabel = "Open downloaded file for s3://example-backups/manifest.json from AWS";
    const moreLabel =
      "More actions for downloaded file s3://example-backups/manifest.json from AWS";
    const revealLabel =
      "Reveal downloaded file for s3://example-backups/manifest.json from AWS in folder";
    const copyLabel =
      "Copy local path for downloaded file s3://example-backups/manifest.json from AWS";
    await user.click(await screen.findByLabelText(moreLabel));
    const copyItem = await screen.findByRole("menuitem", { name: copyLabel });
    const menuGroup = copyItem.closest('[data-slot="dropdown-menu-group"]');
    expect(menuGroup).toContainElement(screen.getByRole("menuitem", { name: revealLabel }));
    await user.click(copyItem);
    await user.click(screen.getByLabelText(openLabel));

    expect(api.openPath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(writeText).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(await screen.findByText("Local path copied")).toBeInTheDocument();
  });

  it("surfaces completed download local action failures", async () => {
    const openPath = vi.fn(async () => {
      throw {
        category: "access-denied",
        title: "Open blocked",
        message: "Portal denied local file access.",
        hint: "Allow desktop portal access for the selected path.",
      } satisfies NormalizedError;
    });
    const revealPath = vi.fn(async () => {
      throw "Portal request failed.";
    });
    await renderWithMockApi({
      api: {
        openPath,
        revealPath,
      },
      transfers: [succeededDownload()],
    });
    const user = userEvent.setup();
    const openLabel = "Open downloaded file for s3://example-backups/manifest.json from AWS";
    const moreLabel =
      "More actions for downloaded file s3://example-backups/manifest.json from AWS";
    const revealLabel =
      "Reveal downloaded file for s3://example-backups/manifest.json from AWS in folder";
    const openButton = await screen.findByLabelText(openLabel);
    const browserStatus = screen.getByLabelText("Browser status").textContent;
    await user.click(openButton);

    expect(
      await screen.findByText("Open local path failed: Portal denied local file access."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent(browserStatus ?? "");

    await user.click(screen.getByLabelText(moreLabel));
    await user.click(await screen.findByRole("menuitem", { name: revealLabel }));
    expect(
      await screen.findByText("Reveal local path failed: Portal request failed."),
    ).toBeInTheDocument();
  });

  it("keeps Cancel visible while a native update moves its row to history", async () => {
    let finishCancel: (() => void) | undefined;
    const cancelTransfer = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishCancel = resolve;
        }),
    );
    const transfer = runningDownload("transfer_pending");
    const { api } = await renderWithMockApi({ api: { cancelTransfer }, transfers: [transfer] });
    const user = userEvent.setup();
    const cancelLabel = "Cancel download of s3://example-backups/running-object.bin from AWS";

    await user.click(await screen.findByLabelText(cancelLabel));

    const pendingButton = screen.getByLabelText(
      "Canceling download of s3://example-backups/running-object.bin from AWS",
    );
    expect(pendingButton).toBeDisabled();
    expect(pendingButton.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
    const { setTransfers } = await import("../../state/transferActivityStore.js");
    act(() =>
      setTransfers([{ ...transfer, bytesDone: 2048, message: "Canceled.", status: "canceled" }]),
    );
    expect(
      screen.getByLabelText(
        "Canceling download of s3://example-backups/running-object.bin from AWS",
      ),
    ).toBe(pendingButton);
    fireEvent.click(pendingButton);
    expect(api.cancelTransfer).toHaveBeenCalledOnce();

    finishCancel?.();
    await waitFor(() =>
      expect(
        screen.queryByLabelText(
          "Canceling download of s3://example-backups/running-object.bin from AWS",
        ),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("tab", { name: /Active/u })).toHaveFocus();
  });

  it("keeps Retry visible while a native update moves its row to active", async () => {
    let finishRetry: (() => void) | undefined;
    const retryTransfer = vi.fn<BuckyApi["retryTransfer"]>(
      () =>
        new Promise((resolve) => {
          finishRetry = () =>
            resolve(
              operationReport({ id: "op_retry_pending", kind: "download", status: "queued" }),
            );
        }),
    );
    const transfer = canceledDownload("transfer_pending_retry");
    await renderWithMockApi({ api: { retryTransfer }, transfers: [transfer] });
    const user = userEvent.setup();
    const retryLabel = "Retry download of s3://example-backups/canceled-object.bin from AWS";
    const pendingRetryLabel =
      "Retrying download of s3://example-backups/canceled-object.bin from AWS";

    const retryButton = await screen.findByLabelText(retryLabel);
    await user.click(retryButton);
    const pendingButton = screen.getByLabelText(pendingRetryLabel);
    const { setTransfers } = await import("../../state/transferActivityStore.js");
    act(() =>
      setTransfers([{ ...transfer, attempts: 2, message: "Retry queued.", status: "queued" }]),
    );

    expect(screen.getByLabelText(pendingRetryLabel)).toBe(pendingButton);
    expect(pendingButton).toBeDisabled();
    expect(pendingButton.querySelector('[data-slot="spinner"]')).toBeInTheDocument();

    finishRetry?.();
    await waitFor(() => expect(screen.queryByLabelText(pendingRetryLabel)).not.toBeInTheDocument());
    expect(screen.getByRole("tab", { name: /History/u })).toHaveFocus();
  });

  it("disables competing completed-download controls while Open is pending", async () => {
    let finishOpen: (() => void) | undefined;
    const openPath = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishOpen = resolve;
        }),
    );
    await renderWithMockApi({ api: { openPath }, transfers: [succeededDownload()] });
    const user = userEvent.setup();

    await user.click(
      await screen.findByLabelText(
        "Open downloaded file for s3://example-backups/manifest.json from AWS",
      ),
    );

    expect(
      screen.getByLabelText(
        "Opening downloaded file for s3://example-backups/manifest.json from AWS",
      ),
    ).toBeDisabled();
    expect(
      screen.getByLabelText(
        "More actions for downloaded file s3://example-backups/manifest.json from AWS",
      ),
    ).toBeDisabled();

    finishOpen?.();
    await waitFor(() =>
      expect(
        screen.getByLabelText(
          "Open downloaded file for s3://example-backups/manifest.json from AWS",
        ),
      ).toBeEnabled(),
    );
  });

  it("keeps a pending secondary action mounted and restores menu-trigger focus", async () => {
    let finishCopy: (() => void) | undefined;
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishCopy = resolve;
        }),
    );
    await renderWithMockApi({ transfers: [succeededDownload()] });
    const user = userEvent.setup();
    const moreLabel =
      "More actions for downloaded file s3://example-backups/manifest.json from AWS";
    const copyLabel =
      "Copy local path for downloaded file s3://example-backups/manifest.json from AWS";
    const pendingCopyLabel =
      "Copying local path for downloaded file s3://example-backups/manifest.json from AWS";

    const moreButton = await screen.findByLabelText(moreLabel);
    moreButton.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menuitem", { name: copyLabel });
    await user.keyboard("{Escape}");
    expect(moreButton).toHaveFocus();
    expect(writeText).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    const copyItem = await screen.findByRole("menuitem", { name: copyLabel });
    copyItem.focus();
    await user.keyboard("{Enter}");

    const pendingItem = await screen.findByRole("menuitem", { name: pendingCopyLabel });
    expect(pendingItem).toHaveAttribute("aria-disabled", "true");
    expect(pendingItem.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: pendingCopyLabel })).toBeDisabled();
    fireEvent.click(pendingItem);
    expect(writeText).toHaveBeenCalledOnce();

    finishCopy?.();
    await waitFor(() => expect(screen.getByLabelText(moreLabel)).toBeEnabled());
    expect(moreButton).toHaveFocus();
  });
});
