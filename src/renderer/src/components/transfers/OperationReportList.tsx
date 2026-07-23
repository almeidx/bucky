import type { ReactElement } from "react";
import type { OperationReport } from "../../../../shared/types.js";
import { OperationReportItem } from "./OperationReportItem.js";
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

  return (
    <div className="operation-report-list flex flex-col gap-2">
      {reports.map((report) => (
        <OperationReportItem
          key={report.id}
          report={report}
          onCancelOperation={onCancelOperation}
          onRetryOperation={onRetryOperation}
        />
      ))}
    </div>
  );
}
