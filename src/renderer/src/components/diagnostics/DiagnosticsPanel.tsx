import type { ReactElement } from "react";
import type { DiagnosticEntry } from "../../../../shared/types.js";
import { Field, FieldContent, FieldDescription, FieldTitle } from "../ui/field.js";
import { Separator } from "../ui/separator.js";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../ui/sheet.js";
import { Switch } from "../ui/switch.js";
import { DiagnosticsEntriesList } from "./DiagnosticsEntriesList.js";
import { buildDiagnosticsPanelModel } from "./diagnosticsPanelModel.js";

const VERBOSE_LOGGING_DESCRIPTION_ID = "diagnostics-verbose-logging-description";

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
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Diagnostics</SheetTitle>
          <SheetDescription>
            Inspect runtime warnings and provider request details.
          </SheetDescription>
        </SheetHeader>
        <Separator />
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="p-6">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle id="diagnostics-verbose-logging-label">Verbose logging</FieldTitle>
                <FieldDescription id={VERBOSE_LOGGING_DESCRIPTION_ID}>
                  {model.verboseLoggingStatus}
                </FieldDescription>
              </FieldContent>
              <Switch
                aria-labelledby="diagnostics-verbose-logging-label"
                aria-describedby={VERBOSE_LOGGING_DESCRIPTION_ID}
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
