import { RefreshCw, X } from "lucide-react";
import type { ReactElement } from "react";
import type { OperationReport } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
import { OperationReportDetails } from "./OperationReportDetails.js";
import { buildOperationReportItemModel } from "./transferDrawerOperationReportItemModel.js";
import type { TransferDrawerOperationActions } from "./transferDrawerTypes.js";

interface OperationReportItemProps extends TransferDrawerOperationActions {
  report: OperationReport;
}

export function OperationReportItem({
  report,
  onCancelOperation,
  onRetryOperation,
}: OperationReportItemProps): ReactElement {
  const model = buildOperationReportItemModel(report);

  return (
    <article className="operation-report">
      <header>
        <span className={model.statusDotClassName} />
        <strong>{model.title}</strong>
        {model.cancelAction && (
          <AppButton
            aria-label={model.cancelAction.ariaLabel}
            className="icon-button subtle col-start-3"
            onClick={() => onCancelOperation(report.id)}
            title={model.cancelAction.title}
          >
            <X />
          </AppButton>
        )}
        {model.retryAction && (
          <AppButton
            aria-label={model.retryAction.ariaLabel}
            className="icon-button subtle col-start-3"
            onClick={() => onRetryOperation(report.id)}
            title={model.retryAction.title}
          >
            <RefreshCw />
          </AppButton>
        )}
        <small>{model.summary}</small>
      </header>
      {model.details.length > 0 && <OperationReportDetails details={model.details} />}
      {model.detailHiddenCount > 0 && <small>{model.detailHiddenCount} more report item(s)</small>}
    </article>
  );
}
