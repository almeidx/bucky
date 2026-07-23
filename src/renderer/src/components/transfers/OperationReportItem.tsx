/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn Card has a fixed div root, so role=article preserves the report's previous landmark semantics. */
import { RefreshCw, X } from "lucide-react";
import type { ReactElement } from "react";
import type { OperationReport } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../ui/card.js";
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
    <Card aria-label={model.title} className="operation-report" role="article" size="sm">
      <CardHeader>
        <CardTitle className="operation-report-title">
          <span aria-hidden="true" className={model.statusDotClassName} />
          <strong>{model.title}</strong>
        </CardTitle>
        {model.cancelAction && (
          <CardAction>
            <Button
              aria-label={model.cancelAction.ariaLabel}
              className="icon-button subtle"
              onClick={() => onCancelOperation(report.id)}
              size="icon"
              title={model.cancelAction.title}
              type="button"
              variant="ghost"
            >
              <X data-icon="inline-start" />
            </Button>
          </CardAction>
        )}
        {model.retryAction && (
          <CardAction>
            <Button
              aria-label={model.retryAction.ariaLabel}
              className="icon-button subtle"
              onClick={() => onRetryOperation(report.id)}
              size="icon"
              title={model.retryAction.title}
              type="button"
              variant="ghost"
            >
              <RefreshCw data-icon="inline-start" />
            </Button>
          </CardAction>
        )}
        <CardDescription>{model.summary}</CardDescription>
      </CardHeader>
      {model.details.length > 0 && (
        <CardContent>
          <OperationReportDetails details={model.details} />
        </CardContent>
      )}
      {model.detailHiddenCount > 0 && (
        <CardFooter>
          <Badge variant="outline">{model.detailHiddenCount} more report item(s)</Badge>
        </CardFooter>
      )}
    </Card>
  );
}
