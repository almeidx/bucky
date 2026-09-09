/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { OperationId, OperationReport } from "../../../../shared/types.js";
import { makeState, renderWithMockApi } from "../../test/appTestHarness.js";

interface OperationReportPatch extends Partial<Omit<OperationReport, "id">> {
  id?: OperationId | string;
}

export function operationReport(patch: OperationReportPatch = {}): OperationReport {
  const kind = patch.kind ?? "delete";
  const report: OperationReport = {
    id: (patch.id ?? `op_${kind}`) as OperationId,
    kind,
    status: patch.status ?? "failed",
    createdAt: patch.createdAt ?? "2026-06-06T00:00:00.000Z",
    updatedAt: patch.updatedAt ?? "2026-06-06T00:00:01.000Z",
    summary: patch.summary ?? `${kind} report.`,
    itemCount: patch.itemCount ?? 1,
    succeeded: patch.succeeded ?? 0,
    failed: patch.failed ?? 1,
    canceled: patch.canceled ?? 0,
    details: patch.details ?? [],
  };
  if (patch.detailsArchived !== undefined) {
    report.detailsArchived = patch.detailsArchived;
  }
  if (patch.retryable !== undefined) {
    report.retryable = patch.retryable;
  }
  return report;
}

export async function renderLiveOperationReports(
  reports: OperationReport[],
  api: Partial<BuckyApi> = {},
): Promise<{ api: BuckyApi; pushReports(reports: OperationReport[]): void }> {
  let reportListener: ((items: OperationReport[]) => void) | undefined;
  const rendered = await renderWithMockApi({
    api: {
      onReportsChanged: vi.fn<BuckyApi["onReportsChanged"]>((callback) => {
        reportListener = callback;
        callback(reports);
        return () => undefined;
      }),
      ...api,
    },
  });
  return {
    ...rendered,
    pushReports(nextReports) {
      reportListener?.(nextReports);
    },
  };
}

export async function renderRestoredOperationReports(
  reports: OperationReport[],
): Promise<{ api: BuckyApi }> {
  const state = makeState();
  state.recentReports = reports;
  return renderWithMockApi({ appState: state });
}
