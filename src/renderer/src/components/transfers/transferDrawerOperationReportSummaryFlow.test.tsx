/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { OperationId, OperationReport } from "../../../../shared/types.js";
import { installAppTestHooks, makeState, renderWithMockApi } from "../../test/appTestHarness.js";

describe("transfer drawer operation report summary flow", () => {
  installAppTestHooks();

  it("keeps every recent operation report accessible in history", async () => {
    const reports: OperationReport[] = Array.from({ length: 4 }, (_, index) => ({
      id: `op_overflow_${index}` as OperationId,
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: `delete finished for batch ${index + 1}.`,
      itemCount: 1,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [],
    }));
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback(reports);
          return () => undefined;
        }),
      },
    });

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
      message: "Deleted current version.",
    }));
    const report: OperationReport = {
      id: "op_detail_overflow" as OperationId,
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "delete finished: 9 succeeded, 0 failed, 0 canceled, 0 skipped.",
      itemCount: details.length,
      succeeded: details.length,
      failed: 0,
      canceled: 0,
      details,
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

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
    const report: OperationReport = {
      id: "op_recent" as OperationId,
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "delete finished: 2 succeeded, 0 failed, 0 canceled, 0 skipped.",
      itemCount: 2,
      succeeded: 2,
      failed: 0,
      canceled: 0,
      details: [
        {
          key: "old/a.txt",
          status: "succeeded",
          message: "Deleted current version.",
        },
      ],
    };
    const state = makeState();
    state.recentReports = [report];

    await renderWithMockApi({ appState: state });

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

  it("shows recursive download unknown-total summaries in the transfer drawer", async () => {
    const report: OperationReport = {
      id: "op_download_prefix" as OperationId,
      kind: "download",
      status: "running",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary:
        "Download running: 3 queued, 3 discovered from prefixes, 1 complete, 2 KiB / 4 KiB downloaded. Prefix totals are still being discovered.",
      itemCount: 3,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [],
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    const reportView = within(await screen.findByRole("article", { name: "Download" }));
    expect(
      reportView.getByText("Running", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(screen.getAllByText(/Prefix totals are still being discovered/u)).toHaveLength(1);
  });

  it("does not show recursive unknown-total wording for direct download summaries", async () => {
    const report: OperationReport = {
      id: "op_download_direct" as OperationId,
      kind: "download",
      status: "running",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "Download running: 2 queued, 1 complete, 2 KiB / 4 KiB downloaded.",
      itemCount: 2,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [],
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    const reportView = within(await screen.findByRole("article", { name: "Download" }));
    expect(
      reportView.getByText("Running", {
        selector: '[data-slot="card-title"] [data-slot="badge"]',
      }),
    ).toBeVisible();
    expect(screen.getAllByText(report.summary)).toHaveLength(1);
    expect(screen.queryByText(/Prefix totals are still being discovered/u)).not.toBeInTheDocument();
  });
});
