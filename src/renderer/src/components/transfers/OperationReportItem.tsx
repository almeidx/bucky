/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn Card has a fixed div root, so role=article preserves the report's previous landmark semantics. */
import { ChevronDown, Download, RefreshCw, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import type { OperationReport } from "../../../../shared/types.js";
import { Alert, AlertDescription } from "../ui/alert.js";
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
import { Spinner } from "../ui/spinner.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { OperationReportDetails } from "./OperationReportDetails.js";
import { buildOperationReportItemModel } from "./transferDrawerOperationReportItemModel.js";
import type { TransferDrawerOperationActions } from "./transferDrawerTypes.js";

interface OperationReportItemProps extends TransferDrawerOperationActions {
  report: OperationReport;
  reportCount: number;
  reportIndex: number;
}

type OperationReportAction = "cancel" | "retry";

export function OperationReportItem({
  report,
  reportCount,
  reportIndex,
  onCancelOperation,
  onExportOperation,
  onRetryOperation,
}: OperationReportItemProps): ReactElement {
  const model = buildOperationReportItemModel(report);
  const [detailsOpen, setDetailsOpen] = useState(report.status === "failed");
  const [pendingAction, setPendingAction] = useState<OperationReportAction | "export">();
  const [actionFailure, setActionFailure] = useState<{
    action: OperationReportAction | "export";
    message: string;
  }>();
  const previousStatusRef = useRef(report.status);
  const openedForFailureRef = useRef(report.status === "failed");
  const cardRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const retryButtonRef = useRef<HTMLButtonElement>(null);
  const detailsButtonRef = useRef<HTMLButtonElement>(null);
  const lastFocusedActionRef = useRef<OperationReportAction>(undefined);
  const lastFocusedElementRef = useRef<HTMLButtonElement>(undefined);
  const actionFailureId = useId();
  const hasDetails = model.details.length > 0;
  const renderCancelAction = Boolean(model.cancelAction || pendingAction === "cancel");
  const renderRetryAction = Boolean(model.retryAction || pendingAction === "retry");
  const renderedActionsRef = useRef({ cancel: renderCancelAction, retry: renderRetryAction });
  const canExport =
    report.status === "succeeded" ||
    report.status === "failed" ||
    report.status === "canceled" ||
    report.status === "skipped";
  const hasActions = renderCancelAction || renderRetryAction || hasDetails || canExport;
  const reportIdentity = `${model.title} report ${reportIndex + 1} of ${reportCount}`;
  const reportLabel = `${reportIdentity}, ${model.statusLabel}`;
  const reportControlTarget = `${model.title.toLowerCase()} report ${reportIndex + 1} of ${reportCount}`;

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    previousStatusRef.current = report.status;
    if (!openedForFailureRef.current && previousStatus !== "failed" && report.status === "failed") {
      openedForFailureRef.current = true;
      setDetailsOpen(true);
    }
  }, [report.status]);

  useLayoutEffect(() => {
    const renderedActions = { cancel: renderCancelAction, retry: renderRetryAction };
    const focusedAction = lastFocusedActionRef.current;
    if (
      focusedAction &&
      renderedActionsRef.current[focusedAction] &&
      !renderedActions[focusedAction]
    ) {
      const activeElement = document.activeElement;
      if (
        activeElement === document.body ||
        activeElement === lastFocusedElementRef.current ||
        !activeElement?.isConnected
      ) {
        (detailsButtonRef.current ?? cardRef.current)?.focus();
      }
      lastFocusedActionRef.current = undefined;
      lastFocusedElementRef.current = undefined;
    }
    renderedActionsRef.current = renderedActions;
  }, [renderCancelAction, renderRetryAction]);

  async function runOperationAction(action: OperationReportAction | "export"): Promise<void> {
    if (pendingAction) {
      return;
    }
    setActionFailure(undefined);
    setPendingAction(action);
    const result =
      action === "cancel"
        ? await onCancelOperation(report.id)
        : action === "retry"
          ? await onRetryOperation(report.id)
          : await onExportOperation(report.id);
    setActionFailure(result.failure ? { action, message: result.failure } : undefined);
    setPendingAction(undefined);
  }

  return (
    <Collapsible className="group/report" open={detailsOpen} onOpenChange={setDetailsOpen}>
      <Card
        aria-label={reportLabel}
        className="min-w-0"
        ref={cardRef}
        role="article"
        size="sm"
        tabIndex={-1}
      >
        <CardHeader>
          <CardTitle className="flex min-w-0 flex-wrap items-center gap-2">
            {model.title}
            <Badge variant={model.statusVariant}>{model.statusLabel}</Badge>
          </CardTitle>
          {hasActions && (
            <CardAction>
              <ButtonGroup aria-label={`${reportIdentity} actions`}>
                {renderCancelAction && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          aria-busy={pendingAction === "cancel" || undefined}
                          aria-describedby={
                            actionFailure?.action === "cancel" ? actionFailureId : undefined
                          }
                          aria-label={
                            pendingAction === "cancel"
                              ? `Canceling ${reportControlTarget}`
                              : `Cancel ${reportControlTarget}`
                          }
                          disabled={pendingAction === "cancel"}
                          onClick={() => void runOperationAction("cancel")}
                          onFocus={(event) => {
                            lastFocusedActionRef.current = "cancel";
                            lastFocusedElementRef.current = event.currentTarget;
                          }}
                          ref={cancelButtonRef}
                          size="icon"
                          type="button"
                          variant="ghost"
                        />
                      }
                    >
                      {pendingAction === "cancel" ? (
                        <Spinner aria-hidden="true" data-icon="inline-start" />
                      ) : (
                        <X data-icon="inline-start" />
                      )}
                    </TooltipTrigger>
                    <TooltipContent>
                      {pendingAction === "cancel" ? "Canceling operation" : "Cancel operation"}
                    </TooltipContent>
                  </Tooltip>
                )}
                {renderRetryAction && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          aria-busy={pendingAction === "retry" || undefined}
                          aria-describedby={
                            actionFailure?.action === "retry" ? actionFailureId : undefined
                          }
                          aria-label={
                            pendingAction === "retry"
                              ? `Retrying ${reportControlTarget}`
                              : `Retry ${reportControlTarget}`
                          }
                          disabled={pendingAction === "retry"}
                          onClick={() => void runOperationAction("retry")}
                          onFocus={(event) => {
                            lastFocusedActionRef.current = "retry";
                            lastFocusedElementRef.current = event.currentTarget;
                          }}
                          ref={retryButtonRef}
                          size="icon"
                          type="button"
                          variant="ghost"
                        />
                      }
                    >
                      {pendingAction === "retry" ? (
                        <Spinner aria-hidden="true" data-icon="inline-start" />
                      ) : (
                        <RefreshCw data-icon="inline-start" />
                      )}
                    </TooltipTrigger>
                    <TooltipContent>
                      {pendingAction === "retry"
                        ? "Retrying operation"
                        : "Retry failed operation items"}
                    </TooltipContent>
                  </Tooltip>
                )}
                {canExport && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          aria-busy={pendingAction === "export" || undefined}
                          aria-describedby={
                            actionFailure?.action === "export" ? actionFailureId : undefined
                          }
                          aria-label={`${pendingAction === "export" ? "Exporting" : "Export"} ${reportControlTarget}`}
                          disabled={pendingAction !== undefined}
                          onClick={() => void runOperationAction("export")}
                          size="icon"
                          type="button"
                          variant="ghost"
                        />
                      }
                    >
                      {pendingAction === "export" ? (
                        <Spinner aria-hidden="true" data-icon="inline-start" />
                      ) : (
                        <Download data-icon="inline-start" />
                      )}
                    </TooltipTrigger>
                    <TooltipContent>Export complete report</TooltipContent>
                  </Tooltip>
                )}
                {hasDetails && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <CollapsibleTrigger
                          render={
                            <Button
                              aria-label={`Toggle ${reportControlTarget} details`}
                              ref={detailsButtonRef}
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
          <CardDescription className="flex min-w-0 flex-col gap-0.5 break-words">
            <span>{model.metadata}</span>
            {model.summary && <span>{model.summary}</span>}
            {report.detailsArchived && (
              <span>
                Showing first {model.details.length} of {report.itemCount} results. Export for
                complete details.
              </span>
            )}
          </CardDescription>
        </CardHeader>
        {actionFailure && (
          <CardContent>
            <Alert className="min-w-0" role="none" variant="destructive">
              <AlertDescription className="min-w-0 break-words" id={actionFailureId}>
                {actionFailure.message}
              </AlertDescription>
            </Alert>
          </CardContent>
        )}
        {hasDetails && (
          <CollapsibleContent render={<CardContent />}>
            <OperationReportDetails details={model.details} label={`${reportIdentity} results`} />
          </CollapsibleContent>
        )}
      </Card>
    </Collapsible>
  );
}
