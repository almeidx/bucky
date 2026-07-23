/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn Card has a fixed div root, so role=article preserves the report's previous landmark semantics. */
import { ChevronDown, RefreshCw, X } from "lucide-react";
import type { ReactElement } from "react";
import type { OperationReport } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
import { ButtonGroup } from "../ui/button-group.js";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card.js";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.js";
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
  const hasDetails = model.details.length > 0;
  const hasActions = Boolean(model.cancelAction || model.retryAction || hasDetails);

  return (
    <Collapsible className="group/report" defaultOpen={report.status === "failed"}>
      <Card aria-label={model.title} className="min-w-0" role="article" size="sm">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {model.title}
            <Badge variant={model.statusVariant}>{model.statusLabel}</Badge>
          </CardTitle>
          {hasActions && (
            <CardAction>
              <ButtonGroup aria-label={`${model.title} report actions`}>
                {model.cancelAction && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          aria-label={model.cancelAction.ariaLabel}
                          onClick={() => onCancelOperation(report.id)}
                          size="icon"
                          type="button"
                          variant="ghost"
                        />
                      }
                    >
                      <X data-icon="inline-start" />
                    </TooltipTrigger>
                    <TooltipContent>{model.cancelAction.title}</TooltipContent>
                  </Tooltip>
                )}
                {model.retryAction && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          aria-label={model.retryAction.ariaLabel}
                          onClick={() => onRetryOperation(report.id)}
                          size="icon"
                          type="button"
                          variant="ghost"
                        />
                      }
                    >
                      <RefreshCw data-icon="inline-start" />
                    </TooltipTrigger>
                    <TooltipContent>{model.retryAction.title}</TooltipContent>
                  </Tooltip>
                )}
                {hasDetails && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <CollapsibleTrigger
                          render={
                            <Button
                              aria-label={`Toggle ${model.title.toLowerCase()} report details`}
                              size="icon"
                              type="button"
                              variant="ghost"
                            />
                          }
                        />
                      }
                    >
                      <ChevronDown
                        className="transition-transform group-data-open/report:rotate-180"
                        data-icon="inline-start"
                      />
                    </TooltipTrigger>
                    <TooltipContent>Toggle report details</TooltipContent>
                  </Tooltip>
                )}
              </ButtonGroup>
            </CardAction>
          )}
          <CardDescription className="break-words">{model.summary}</CardDescription>
        </CardHeader>
        {hasDetails && (
          <CollapsibleContent render={<CardContent />}>
            <OperationReportDetails details={model.details} />
          </CollapsibleContent>
        )}
      </Card>
    </Collapsible>
  );
}
