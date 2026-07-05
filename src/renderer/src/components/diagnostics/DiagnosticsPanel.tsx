import { TerminalSquare, X } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
import { Checkbox } from "../ui/checkbox.js";
import type { DiagnosticEntry } from "../../../../shared/types.js";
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
      <AppButton
        aria-label="Open diagnostics"
        className="diagnostics-toggle"
        onClick={() => void onSetOpen(true)}
      >
        <TerminalSquare />
      </AppButton>
    );
  }

  return (
    <aside aria-label="Diagnostics" className="diagnostics-panel">
      <header>
        <strong>Diagnostics</strong>
        <AppButton aria-label="Close diagnostics" onClick={() => void onSetOpen(false)}>
          <X />
        </AppButton>
      </header>
      <div className="diagnostics-controls">
        <label htmlFor="diagnostics-verbose-logging">
          <Checkbox
            aria-label="Verbose logging"
            checked={verboseLogging}
            id="diagnostics-verbose-logging"
            onCheckedChange={(checked) => void onVerboseLoggingChange(checked)}
          />
          Verbose logging
        </label>
        <small>{model.verboseLoggingStatus}</small>
      </div>
      <DiagnosticsEntriesList entries={model.entries} />
    </aside>
  );
}
