/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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
          key: "old/copied.txt",
          targetKey: "new/copied.txt",
          status: "succeeded",
          message: "Copied destination and deleted original.",
        },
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

    const reportElement = await screen.findByRole("article", {
      name: "Rename report 1 of 1, Failed",
    });
    expect(reportElement).toHaveAttribute("data-slot", "card");
    const reportView = within(reportElement);
    expect(
      reportView.getByText("Failed", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(
      reportView.getByText(
        "4 items · 1 succeeded · 1 failed · 1 canceled · 1 skipped · Updated 2026-06-06 00:00:01 UTC",
      ),
    ).toBeVisible();
    expect(reportView.queryByText(report.summary)).not.toBeInTheDocument();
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
    expect(
      reportView
        .getByRole("list", { name: "Rename report 1 of 1 results" })
        .querySelectorAll('[data-slot="item"]'),
    ).toHaveLength(4);
    expect(
      Array.from(
        reportView
          .getByRole("list", { name: "Rename report 1 of 1 results" })
          .querySelectorAll('[data-slot="item-title"]'),
        (item) => item.textContent,
      ),
    ).toEqual([
      "old/source.txt -> new/source.txt",
      "old/existing.txt -> new/existing.txt",
      "old/canceled.txt -> new/canceled.txt",
      "old/copied.txt -> new/copied.txt",
    ]);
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
    expect(reportView.getByLabelText("Retry rename report 1 of 1")).toBeInTheDocument();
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

    const reportView = within(
      await screen.findByRole("article", { name: "Upload report 1 of 1, Succeeded" }),
    );
    expect(
      reportView.getByText("Succeeded", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(reportView.queryByText(report.summary)).not.toBeInTheDocument();
    expect(
      reportView.getByText("2 items · 1 succeeded · 1 skipped · Updated 2026-06-06 00:00:01 UTC"),
    ).toBeVisible();
    await user.click(
      reportView.getByRole("button", { name: "Toggle upload report 1 of 1 details" }),
    );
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
    expect(reportView.queryByLabelText(/Retry upload report/u)).not.toBeInTheDocument();
    expect(reportView.queryByLabelText(/Cancel upload report/u)).not.toBeInTheDocument();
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
    for (const index of [1, 2, 3, 4]) {
      expect(
        screen.getByRole("article", { name: `Delete report ${index} of 4, Succeeded` }),
      ).toBeInTheDocument();
    }
  });

  it("discloses every operation report detail without inert overflow badges", async () => {
    const user = userEvent.setup();
    const longSource = `prefix/escaped\u0000-${"segment-".repeat(18)}source.txt`;
    const longTarget = `archive/unsafe\u202e-${"destination-".repeat(14)}source.txt`;
    const escapedLongSource = `prefix/escaped\\u0000-${"segment-".repeat(18)}source.txt`;
    const escapedLongTarget = `archive/unsafe\\u202e-${"destination-".repeat(14)}source.txt`;
    const longMessage = `The provider rejected this object after ${"a long response ".repeat(8)}ended.`;
    const longHint = `Verify ${"the scoped delete permission and bucket policy ".repeat(6)}before retrying.`;
    const details = Array.from({ length: 9 }, (_item, index) =>
      index === 8
        ? {
            key: longSource,
            targetKey: longTarget,
            status: "failed" as const,
            message: longMessage,
            error: {
              category: "access-denied" as const,
              title: "Permission denied",
              message: longMessage,
              hint: longHint,
            },
          }
        : {
            key: `prefix/item-${index + 1}.txt`,
            status: "succeeded" as const,
            message: "Delete request completed.",
          },
    );
    await renderLiveOperationReports([
      operationReport({
        id: "op_detail_overflow",
        status: "failed",
        summary: "delete finished: 8 succeeded, 1 failed, 0 canceled, 0 skipped.",
        itemCount: details.length,
        succeeded: details.length - 1,
        failed: 1,
        details,
      }),
    ]);

    const reportView = within(
      await screen.findByRole("article", { name: "Delete report 1 of 1, Failed" }),
    );
    expect(
      reportView.getByText("Failed", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    await user.click(
      reportView.getByRole("button", { name: "Toggle delete report 1 of 1 details" }),
    );
    expect(reportView.queryByText("prefix/item-1.txt")).not.toBeInTheDocument();
    await user.click(
      reportView.getByRole("button", { name: "Toggle delete report 1 of 1 details" }),
    );

    expect(reportView.getByText("prefix/item-8.txt")).toBeInTheDocument();
    expect(
      reportView.getByText(`${escapedLongSource} -> ${escapedLongTarget}`),
    ).toBeInTheDocument();
    expect(reportView.queryByText(`${longSource} -> ${longTarget}`)).not.toBeInTheDocument();
    expect(reportView.getByText(longMessage)).toBeInTheDocument();
    expect(reportView.getByText(longHint)).toBeInTheDocument();
    expect(reportView.queryByText(/more report item/u)).not.toBeInTheDocument();
  });

  it("exports skipped operation reports", async () => {
    const report = operationReport({
      id: "op_skipped",
      kind: "upload",
      status: "skipped",
      itemCount: 1,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [
        { key: "existing.txt", status: "skipped", message: "Skipped existing destination." },
      ],
    });
    const { api } = await renderLiveOperationReports([report]);
    const reportView = within(
      await screen.findByRole("article", { name: "Upload report 1 of 1, Skipped" }),
    );
    const exportButton = reportView.getByRole("button", { name: "Export upload report 1 of 1" });
    expect(exportButton).toBeEnabled();
    await userEvent.setup().click(exportButton);
    expect(api.exportOperationReport).toHaveBeenCalledExactlyOnceWith(report.id);
  });

  it("exports all archived results with pending and failure feedback", async () => {
    let rejectExport: ((error: Error) => void) | undefined;
    const exportOperationReport = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectExport = reject;
        }),
    );
    const report = operationReport({
      id: "op_archived",
      status: "failed",
      itemCount: 1_200,
      succeeded: 1_199,
      failed: 1,
      detailsArchived: true,
      details: Array.from({ length: 20 }, (_, index) => ({
        key: `file-${index}.txt`,
        status: "succeeded",
        message: "Downloaded.",
      })),
    });
    await renderLiveOperationReports([report], { exportOperationReport });
    const reportView = within(
      await screen.findByRole("article", { name: "Delete report 1 of 1, Failed" }),
    );
    expect(
      reportView.getByText("Showing first 20 of 1200 results. Export for complete details."),
    ).toBeVisible();
    expect(reportView.getAllByRole("listitem")).toHaveLength(20);
    expect(reportView.getByText(/1200 items · 1199 succeeded · 1 failed/u)).toBeVisible();
    const user = userEvent.setup();
    await user.click(reportView.getByRole("button", { name: "Export delete report 1 of 1" }));
    const pendingButton = reportView.getByRole("button", {
      name: "Exporting delete report 1 of 1",
    });
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveAttribute("aria-busy", "true");
    await user.click(pendingButton);
    expect(exportOperationReport).toHaveBeenCalledExactlyOnceWith("op_archived");
    await act(async () => {
      rejectExport?.(new Error("Archive could not be read."));
    });
    const retryExport = reportView.getByRole("button", { name: "Export delete report 1 of 1" });
    expect(retryExport).toBeEnabled();
    expect(retryExport).toHaveAccessibleDescription(
      /Export report failed: Archive could not be read/u,
    );
    exportOperationReport.mockResolvedValueOnce(undefined);
    await user.click(retryExport);
    await waitFor(() => expect(retryExport).toBeEnabled());
    expect(reportView.queryByText(/Export report failed/u)).not.toBeInTheDocument();
    expect(exportOperationReport).toHaveBeenCalledTimes(2);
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

    const reportView = within(
      await screen.findByRole("article", { name: "Delete report 1 of 1, Succeeded" }),
    );
    expect(
      reportView.getByText("Succeeded", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(reportView.queryByText(report.summary)).not.toBeInTheDocument();
    expect(
      reportView.getByText("2 items · 2 succeeded · Updated 2026-06-06 00:00:01 UTC"),
    ).toBeVisible();
    await user.click(
      reportView.getByRole("button", { name: "Toggle delete report 1 of 1 details" }),
    );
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

      const reportView = within(
        await screen.findByRole("article", { name: "Download report 1 of 1, Running" }),
      );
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

  it("opens details once when a running report fails and respects a later manual close", async () => {
    const user = userEvent.setup();
    const runningReport = operationReport({
      id: "op_transition",
      kind: "delete",
      status: "running",
      summary: "Delete running: deleting 0 of 1 discovered object(s).",
      itemCount: 1,
      succeeded: 0,
      failed: 0,
      details: [
        {
          key: "blocked.txt",
          status: "failed",
          message: "Access denied.",
        },
      ],
    });
    const { pushReports } = await renderLiveOperationReports([runningReport]);
    const newTab = screen.getByLabelText("New tab");
    expect(screen.queryByText("blocked.txt")).not.toBeInTheDocument();
    newTab.focus();

    const failedReport = {
      ...runningReport,
      status: "failed" as const,
      failed: 1,
      retryable: true,
      summary: "delete finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
    };
    act(() => pushReports([failedReport]));

    const failedReportView = within(
      await screen.findByRole("article", { name: "Delete report 1 of 1, Failed" }),
    );
    expect(await failedReportView.findByText("blocked.txt")).toBeVisible();
    expect(document.activeElement).toBe(newTab);

    await user.click(
      failedReportView.getByRole("button", { name: "Toggle delete report 1 of 1 details" }),
    );
    expect(failedReportView.queryByText("blocked.txt")).not.toBeInTheDocument();
    newTab.focus();
    act(() =>
      pushReports([
        {
          ...failedReport,
          updatedAt: "2026-06-06T00:00:02.000Z",
        },
      ]),
    );

    expect(failedReportView.queryByText("blocked.txt")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(newTab);
  });
});
