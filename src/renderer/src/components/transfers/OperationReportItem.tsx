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
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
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
    <Card aria-label={model.title} role="article" size="sm">
      <CardHeader>
        <CardTitle>
          {model.title} <Badge variant={model.statusVariant}>{model.statusLabel}</Badge>
        </CardTitle>
        {model.cancelAction && (
          <CardAction>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={model.cancelAction.ariaLabel}
                    onClick={() => onCancelOperation(report.id)}
                    size="icon-lg"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <X data-icon="inline-start" />
              </TooltipTrigger>
              <TooltipContent>{model.cancelAction.title}</TooltipContent>
            </Tooltip>
          </CardAction>
        )}
        {model.retryAction && (
          <CardAction>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={model.retryAction.ariaLabel}
                    onClick={() => onRetryOperation(report.id)}
                    size="icon-lg"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <RefreshCw data-icon="inline-start" />
              </TooltipTrigger>
              <TooltipContent>{model.retryAction.title}</TooltipContent>
            </Tooltip>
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
