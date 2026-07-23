import type { ReactElement } from "react";
import type { OperationReport } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { ScrollArea } from "../ui/scroll-area.js";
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
    <ScrollArea className="operation-report-list max-h-[172px]">
      <div className="flex flex-col gap-2 px-2.5 pb-2.5">
        {visibleItems.map((report) => (
          <OperationReportItem
            key={report.id}
            report={report}
            onCancelOperation={onCancelOperation}
            onRetryOperation={onRetryOperation}
          />
        ))}
        {hiddenCount > 0 && <Badge variant="outline">{hiddenCount} more operation report(s)</Badge>}
      </div>
    </ScrollArea>
  );
}
