/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick } from "../../test/appTestHarness.js";
import {
  operationReport,
  renderLiveOperationReports,
} from "./transferDrawerOperationActionsFlowTestHelpers.js";

describe("transfer drawer operation cancel actions flow", () => {
  installAppTestHooks();

  it("cancels a running operation from the transfer drawer report", async () => {
    const report = operationReport({
      id: "op_cancel_batch",
      kind: "delete",
      status: "running",
      summary: "Delete running: deleting 2 of 10 discovered object(s).",
      itemCount: 2,
      succeeded: 2,
      failed: 0,
    });
    const { api } = await renderLiveOperationReports([report]);
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Cancel delete operation"));

    expect(api.cancelOperation).toHaveBeenCalledWith("op_cancel_batch");
  });

  it("cancels a queued operation from the transfer drawer report", async () => {
    const report = operationReport({
      id: "op_cancel_queued",
      kind: "tag-edit",
      status: "queued",
      summary: "Tag edit queued.",
      itemCount: 0,
      failed: 0,
    });
    const { api } = await renderLiveOperationReports([report]);
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Cancel tag edit operation"));

    expect(api.cancelOperation).toHaveBeenCalledWith("op_cancel_queued");
  });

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
      await user.click(await screen.findByLabelText("Cancel delete operation"));

      expect(api.cancelOperation).toHaveBeenCalledWith("op_cancel_failed");
      expect(
        await screen.findByText("Cancel operation failed: Cancel request rejected."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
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

    const deleteReport = await screen.findByRole("article", { name: "Delete" });
    const metadataRewriteReport = screen.getByRole("article", { name: "Metadata Rewrite" });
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
    expect(screen.queryByLabelText("Cancel delete operation")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel rename operation")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel metadata rewrite operation")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /History/u }));
    const renameReport = screen.getByRole("article", { name: "Rename" });
    expect(
      within(renameReport).getByText("Succeeded", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(screen.queryByLabelText("Cancel rename operation")).not.toBeInTheDocument();
    expect(api.cancelOperation).not.toHaveBeenCalled();
  });
});
