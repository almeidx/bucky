import { TerminalSquare, X } from "lucide-react";
import type { ReactElement } from "react";
import type { DiagnosticEntry } from "../../../../shared/types.js";
import { Button } from "../ui/button.js";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "../ui/card.js";
import { Field, FieldContent, FieldDescription, FieldTitle } from "../ui/field.js";
import { Separator } from "../ui/separator.js";
import { Switch } from "../ui/switch.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { DiagnosticsEntriesList } from "./DiagnosticsEntriesList.js";
import { buildDiagnosticsPanelModel } from "./diagnosticsPanelModel.js";

export function DiagnosticsPanel({
  diagnostics,
  open,
  verboseLogging,
  onSetOpen,
  onVerboseLoggingChange,
}: {
  diagnostics: DiagnosticEntry[];
  open: boolean;
  verboseLogging: boolean;
  onSetOpen(diagnosticsOpen: boolean): Promise<void>;
  onVerboseLoggingChange(verboseLogging: boolean): Promise<void>;
}): ReactElement {
  const model = buildDiagnosticsPanelModel(diagnostics, verboseLogging);

  if (!open) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Open diagnostics"
              className="fixed right-6 bottom-14 size-10"
              onClick={() => void onSetOpen(true)}
              size="icon-lg"
              type="button"
              variant="outline"
            />
          }
        >
          <TerminalSquare data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Open diagnostics</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <aside
      aria-label="Diagnostics"
      className="diagnostics-panel fixed top-3 right-3 bottom-3 z-20 w-[420px] max-w-[calc(100vw-1.5rem)]"
    >
      <Card className="h-full gap-0 py-0" size="sm">
        <CardHeader className="py-3">
          <CardTitle>Diagnostics</CardTitle>
          <CardAction>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Close diagnostics"
                    onClick={() => void onSetOpen(false)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <X data-icon="inline-start" />
              </TooltipTrigger>
              <TooltipContent>Close diagnostics</TooltipContent>
            </Tooltip>
          </CardAction>
        </CardHeader>
        <Separator />
        <CardContent className="flex min-h-0 flex-1 flex-col px-0">
          <div className="p-3">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle id="diagnostics-verbose-logging-label">Verbose logging</FieldTitle>
                <FieldDescription>{model.verboseLoggingStatus}</FieldDescription>
              </FieldContent>
              <Switch
                aria-labelledby="diagnostics-verbose-logging-label"
                checked={verboseLogging}
                onCheckedChange={(checked) => void onVerboseLoggingChange(checked)}
              />
            </Field>
          </div>
          <Separator />
          <DiagnosticsEntriesList entries={model.entries} />
        </CardContent>
      </Card>
    </aside>
  );
}
