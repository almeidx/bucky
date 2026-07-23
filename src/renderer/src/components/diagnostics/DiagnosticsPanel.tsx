import { TerminalSquare, X } from "lucide-react";
import type { ReactElement } from "react";
import type { DiagnosticEntry } from "../../../../shared/types.js";
import { Button } from "../ui/button.js";
import { Field, FieldContent, FieldDescription, FieldTitle } from "../ui/field.js";
import { Separator } from "../ui/separator.js";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../ui/sheet.js";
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

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen !== open) {
          void onSetOpen(nextOpen);
        }
      }}
    >
      {!open && (
        <Tooltip>
          <SheetTrigger
            render={
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Open diagnostics"
                    className="fixed right-6 bottom-14"
                    size="icon-lg"
                    type="button"
                    variant="outline"
                  />
                }
              />
            }
          >
            <TerminalSquare data-icon="inline-start" />
          </SheetTrigger>
          <TooltipContent>Open diagnostics</TooltipContent>
        </Tooltip>
      )}
      <SheetContent showCloseButton={false}>
        <SheetHeader className="relative">
          <SheetTitle>Diagnostics</SheetTitle>
          <SheetDescription>
            Inspect runtime warnings and provider request details.
          </SheetDescription>
          <Tooltip>
            <TooltipTrigger
              render={
                <SheetClose
                  render={
                    <Button
                      aria-label="Close diagnostics"
                      className="absolute top-4 right-4"
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    />
                  }
                />
              }
            >
              <X data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>Close diagnostics</TooltipContent>
          </Tooltip>
        </SheetHeader>
        <Separator />
        <div className="flex min-h-0 flex-1 flex-col">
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
        </div>
      </SheetContent>
    </Sheet>
  );
}
