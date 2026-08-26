/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  operationReport,
  renderLiveOperationReports,
  renderRestoredOperationReports,
} from "./transferDrawerOperationActionsFlowTestHelpers.js";

describe("transfer drawer operation report flow", () => {
  installAppTestHooks();

  it("shows per-object operation report details in the transfer drawer", async () => {
    const report = operationReport({
      id: "op_report",
      kind: "rename",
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
    });
    const { api } = await renderLiveOperationReports([report]);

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
    const report = operationReport({
      id: "op_upload_report",
      kind: "upload",
      status: "succeeded",
      summary: "upload finished: 1 succeeded, 0 failed, 0 canceled, 1 skipped.",
      itemCount: 2,
      succeeded: 1,
      failed: 0,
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
    });
    await renderLiveOperationReports([report]);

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

  it("keeps every recent operation report accessible in history", async () => {
    const reports = Array.from({ length: 4 }, (_, index) =>
      operationReport({
        id: `op_overflow_${index}`,
        status: "succeeded",
        summary: `delete finished for batch ${index + 1}.`,
        succeeded: 1,
        failed: 0,
      }),
    );
    await renderLiveOperationReports(reports);

    expect((await screen.findAllByText("delete finished for batch 1.")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("delete finished for batch 2.").length).toBeGreaterThan(0);
    expect(screen.getAllByText("delete finished for batch 3.").length).toBeGreaterThan(0);
    expect(screen.getAllByText("delete finished for batch 4.").length).toBeGreaterThan(0);
    expect(screen.getByRole("tab", { name: /History/u })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText(/more operation report/u)).not.toBeInTheDocument();
  });

  it("discloses every operation report detail without inert overflow badges", async () => {
    const user = userEvent.setup();
    const details = Array.from({ length: 9 }, (_item, index) => ({
      key: `prefix/item-${index + 1}.txt`,
      status: "succeeded" as const,
      message: "Delete request completed.",
    }));
    await renderLiveOperationReports([
      operationReport({
        id: "op_detail_overflow",
        status: "succeeded",
        summary: "delete finished: 9 succeeded, 0 failed, 0 canceled, 0 skipped.",
        itemCount: details.length,
        succeeded: details.length,
        failed: 0,
        details,
      }),
    ]);

    const reportView = within(await screen.findByRole("article", { name: "Delete" }));
    expect(
      reportView.getByText("Succeeded", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(reportView.queryByText("prefix/item-1.txt")).not.toBeInTheDocument();
    await user.click(reportView.getByRole("button", { name: "Toggle delete report details" }));

    expect(reportView.getByText("prefix/item-8.txt")).toBeInTheDocument();
    expect(reportView.getByText("prefix/item-9.txt")).toBeInTheDocument();
    expect(reportView.queryByText(/more report item/u)).not.toBeInTheDocument();
  });

  it("restores recent operation reports from persisted state", async () => {
    const user = userEvent.setup();
    const report = operationReport({
      id: "op_recent",
      status: "succeeded",
      summary: "delete finished: 2 succeeded, 0 failed, 0 canceled, 0 skipped.",
      itemCount: 2,
      succeeded: 2,
      failed: 0,
      details: [
        {
          key: "old/a.txt",
          status: "succeeded",
          message: "Delete request completed.",
        },
      ],
    });
    await renderRestoredOperationReports([report]);

    const reportView = within(await screen.findByRole("article", { name: "Delete" }));
    expect(
      reportView.getByText("Succeeded", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(reportView.getByText(report.summary)).toBeInTheDocument();
    await user.click(reportView.getByRole("button", { name: "Toggle delete report details" }));
    expect(reportView.getByText("old/a.txt")).toBeInTheDocument();
  });

  it.each([
    {
      totals: "recursive",
      id: "op_download_prefix",
      summary:
        "Download running: 3 queued, 3 discovered from prefixes, 1 complete, 2 KiB / 4 KiB downloaded. Prefix totals are still being discovered.",
      itemCount: 3,
      unknownTotalMentions: 1,
    },
    {
      totals: "direct",
      id: "op_download_direct",
      summary: "Download running: 2 queued, 1 complete, 2 KiB / 4 KiB downloaded.",
      itemCount: 2,
      unknownTotalMentions: 0,
    },
  ])(
    "shows $totals download summaries with the matching unknown-total wording",
    async ({ id, summary, itemCount, unknownTotalMentions }) => {
      await renderLiveOperationReports([
        operationReport({
          id,
          kind: "download",
          status: "running",
          summary,
          itemCount,
          succeeded: 1,
          failed: 0,
        }),
      ]);

      const reportView = within(await screen.findByRole("article", { name: "Download" }));
      expect(
        reportView.getByText("Running", {
          selector: '[data-slot="card-title"] [data-slot="badge"]',
        }),
      ).toBeVisible();
      expect(screen.getAllByText(summary)).toHaveLength(1);
      expect(screen.queryAllByText(/Prefix totals are still being discovered/u)).toHaveLength(
        unknownTotalMentions,
      );
    },
  );
});
