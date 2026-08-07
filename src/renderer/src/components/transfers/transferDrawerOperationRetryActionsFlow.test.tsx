/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  operationReport,
  renderLiveOperationReports,
  renderRestoredOperationReports,
} from "./transferDrawerOperationActionsFlowTestHelpers.js";

describe("transfer drawer operation retry actions flow", () => {
  installAppTestHooks();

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

    await user.click(await screen.findByLabelText("Retry rename operation"));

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

    await user.click(await screen.findByLabelText("Retry delete operation"));

    expect(api.retryOperation).toHaveBeenCalledWith("op_retry_failed");
    expect(
      await screen.findByText("Retry operation failed: Retry context expired."),
    ).toBeInTheDocument();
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

    const reportView = within(await screen.findByRole("article", { name: "Rename" }));
    expect(
      reportView.getByText("Failed", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(screen.queryByLabelText("Retry rename operation")).not.toBeInTheDocument();
  });
});
