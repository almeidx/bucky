/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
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

    const reportElement = await screen.findByRole("article", { name: "Rename" });
    expect(reportElement).toHaveAttribute("data-slot", "card");
    const reportView = within(reportElement);
    expect(
      reportView.getByText("Failed", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(reportView.getByText(report.summary)).toBeInTheDocument();
    const failedItem = reportView
      .getByText("old/source.txt -> new/source.txt", { selector: '[data-slot="item-title"]' })
      .closest('[data-slot="item"]');
    const succeededItem = reportView
      .getByText("old/copied.txt -> new/copied.txt", { selector: '[data-slot="item-title"]' })
      .closest('[data-slot="item"]');
    const skippedItem = reportView
      .getByText("old/existing.txt -> new/existing.txt", { selector: '[data-slot="item-title"]' })
      .closest('[data-slot="item"]');
    const canceledItem = reportView
      .getByText("old/canceled.txt -> new/canceled.txt", { selector: '[data-slot="item-title"]' })
      .closest('[data-slot="item"]');
    expect(failedItem).toBeInstanceOf(HTMLElement);
    expect(succeededItem).toBeInstanceOf(HTMLElement);
    expect(skippedItem).toBeInstanceOf(HTMLElement);
    expect(canceledItem).toBeInstanceOf(HTMLElement);
    const failedItemView = within(failedItem as HTMLElement);
    const succeededItemView = within(succeededItem as HTMLElement);
    const skippedItemView = within(skippedItem as HTMLElement);
    const canceledItemView = within(canceledItem as HTMLElement);
    expect(failedItemView.getByText("Failed", { selector: '[data-slot="badge"]' })).toBeVisible();
    expect(
      failedItemView.getByText(/original delete failed/u, {
        selector: '[data-slot="item-description"]',
      }),
    ).toBeVisible();
    expect(
      succeededItemView.getByText("Succeeded", { selector: '[data-slot="badge"]' }),
    ).toBeVisible();
    expect(
      succeededItemView.getByText(/deleted original/u, {
        selector: '[data-slot="item-description"]',
      }),
    ).toBeVisible();
    expect(skippedItemView.getByText("Skipped", { selector: '[data-slot="badge"]' })).toBeVisible();
    expect(
      skippedItemView.getByText(/existing destination/u, {
        selector: '[data-slot="item-description"]',
      }),
    ).toBeVisible();
    expect(
      canceledItemView.getByText("Canceled", { selector: '[data-slot="badge"]' }),
    ).toBeVisible();
    expect(
      canceledItemView.getByText(/before copy/u, {
        selector: '[data-slot="item-description"]',
      }),
    ).toBeVisible();
    expect(
      failedItemView.getByText(/s3:DeleteObject/u, {
        selector: '[data-slot="item-description"]',
      }),
    ).toBeVisible();
    expect(reportView.getByLabelText("Retry rename operation")).toBeInTheDocument();
    expect(api.retryOperation).not.toHaveBeenCalled();
    expect(api.onReportsChanged).toHaveBeenCalled();
  });

  it("renders upload operation report details in the transfer drawer", async () => {
    const user = userEvent.setup();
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

    const reportView = within(await screen.findByRole("article", { name: "Upload" }));
    expect(
      reportView.getByText("Succeeded", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(reportView.getByText(report.summary)).toBeInTheDocument();
    await user.click(reportView.getByRole("button", { name: "Toggle upload report details" }));
    const succeededItem = reportView
      .getByText("uploads/new-report.csv", { selector: '[data-slot="item-title"]' })
      .closest('[data-slot="item"]');
    const skippedItem = reportView
      .getByText("uploads/existing-report.csv", { selector: '[data-slot="item-title"]' })
      .closest('[data-slot="item"]');
    expect(succeededItem).toBeInstanceOf(HTMLElement);
    expect(skippedItem).toBeInstanceOf(HTMLElement);
    const succeededItemView = within(succeededItem as HTMLElement);
    const skippedItemView = within(skippedItem as HTMLElement);
    expect(
      succeededItemView.getByText("Succeeded", { selector: '[data-slot="badge"]' }),
    ).toBeVisible();
    expect(
      succeededItemView.getByText(/Upload complete\./u, {
        selector: '[data-slot="item-description"]',
      }),
    ).toBeVisible();
    expect(skippedItemView.getByText("Skipped", { selector: '[data-slot="badge"]' })).toBeVisible();
    expect(
      skippedItemView.getByText(/existing destination/u, {
        selector: '[data-slot="item-description"]',
      }),
    ).toBeVisible();
    expect(reportView.queryByLabelText("Retry upload operation")).not.toBeInTheDocument();
    expect(reportView.queryByLabelText("Cancel upload operation")).not.toBeInTheDocument();
  });
});
