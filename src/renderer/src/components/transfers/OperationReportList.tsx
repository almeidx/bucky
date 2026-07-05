import type { ReactElement } from "react";
import type { OperationReport } from "../../../../shared/types.js";
import { OperationReportItem } from "./OperationReportItem.js";
import { visibleOperationReports } from "./transferDrawerListState.js";
import type { TransferDrawerOperationActions } from "./transferDrawerTypes.js";

interface OperationReportListProps extends TransferDrawerOperationActions {
  reports: OperationReport[];
}

export function OperationReportList({
  reports,
  onCancelOperation,
  onRetryOperation,
}: OperationReportListProps): ReactElement | null {
  if (reports.length === 0) {
    return null;
  }
  const { hiddenCount, visibleItems } = visibleOperationReports(reports);

  return (
    <div className="operation-report-list">
      {visibleItems.map((report) => (
        <OperationReportItem
          key={report.id}
          report={report}
          onCancelOperation={onCancelOperation}
          onRetryOperation={onRetryOperation}
        />
      ))}
      {hiddenCount > 0 && <small>{hiddenCount} more operation report(s)</small>}
    </div>
  );
}
