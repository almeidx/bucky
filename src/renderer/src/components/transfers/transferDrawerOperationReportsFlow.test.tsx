/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OperationId, OperationReport } from "../../../../shared/types.js";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("transfer drawer operation report flow", () => {
  installAppTestHooks();

  it("shows per-object operation report details in the transfer drawer", async () => {
    const report: OperationReport = {
      id: "op_report" as OperationId,
      kind: "rename",
      status: "failed",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "rename finished: 1 succeeded, 1 failed, 1 canceled, 1 skipped.",
      itemCount: 4,
      succeeded: 1,
      failed: 1,
      canceled: 1,
      retryable: true,
      details: [
        {
          key: "old/source.txt",
          targetKey: "new/source.txt",
          status: "failed",
          message: "Copied destination, but original delete failed: The provider denied delete.",
          error: {
            category: "access-denied",
            title: "Permission denied",
            message: "The provider denied delete.",
            hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
          },
        },
        {
          key: "old/copied.txt",
          targetKey: "new/copied.txt",
          status: "succeeded",
          message: "Copied destination and deleted original.",
        },
        {
          key: "old/existing.txt",
          targetKey: "new/existing.txt",
          status: "skipped",
          message: "Skipped existing destination.",
        },
        {
          key: "old/canceled.txt",
          targetKey: "new/canceled.txt",
          status: "canceled",
          message: "Canceled before copy.",
        },
      ],
    };
    const { api } = await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByText("Rename · failed")).toBeInTheDocument();
    const reportList = document.querySelector(".operation-report-list");
    expect(reportList).toBeInstanceOf(HTMLElement);
    const reportView = within(reportList as HTMLElement);
    expect(reportView.getByRole("article", { name: "Rename · failed" })).toHaveAttribute(
      "data-slot",
      "card",
    );
    expect(reportView.getByText(report.summary)).toBeInTheDocument();
    expect(reportView.getByText("old/source.txt -> new/source.txt")).toBeInTheDocument();
    expect(reportView.getByText(/Failed .* original delete failed/u)).toBeInTheDocument();
    expect(reportView.getByText(/Succeeded .* deleted original/u)).toBeInTheDocument();
    expect(reportView.getByText(/Skipped .* existing destination/u)).toBeInTheDocument();
    expect(reportView.getByText(/Canceled .* before copy/u)).toBeInTheDocument();
    expect(reportView.getByText(/s3:DeleteObject/u)).toBeInTheDocument();
    expect(reportView.getByLabelText("Retry rename operation")).toBeInTheDocument();
    expect(api.retryOperation).not.toHaveBeenCalled();
    expect(api.onReportsChanged).toHaveBeenCalled();
  });

  it("renders upload operation report details in the transfer drawer", async () => {
    const report: OperationReport = {
      id: "op_upload_report" as OperationId,
      kind: "upload",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "upload finished: 1 succeeded, 0 failed, 0 canceled, 1 skipped.",
      itemCount: 2,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [
        {
          key: "uploads/new-report.csv",
          status: "succeeded",
          message: "Upload complete.",
        },
        {
          key: "uploads/existing-report.csv",
          status: "skipped",
          message: "Skipped existing destination.",
        },
      ],
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByText("Upload · succeeded")).toBeInTheDocument();
    const reportList = document.querySelector(".operation-report-list");
    expect(reportList).toBeInstanceOf(HTMLElement);
    const reportView = within(reportList as HTMLElement);
    expect(reportView.getByText(report.summary)).toBeInTheDocument();
    expect(reportView.getByText("uploads/new-report.csv")).toBeInTheDocument();
    expect(reportView.getByText(/Succeeded .* Upload complete\./u)).toBeInTheDocument();
    expect(reportView.getByText("uploads/existing-report.csv")).toBeInTheDocument();
    expect(reportView.getByText(/Skipped .* existing destination/u)).toBeInTheDocument();
    expect(reportView.queryByLabelText("Retry upload operation")).not.toBeInTheDocument();
    expect(reportView.queryByLabelText("Cancel upload operation")).not.toBeInTheDocument();
  });
});
