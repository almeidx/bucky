import { ShieldAlert } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import type { ImportCandidate } from "../../../../shared/types.js";
import type { ConnectionImportHttpWarningModel } from "./connectionImportSectionModel.js";
import { ConnectionImportWarningMessage } from "./ConnectionImportWarningMessage.js";

interface ConnectionImportHttpWarningProps {
  candidate?: ImportCandidate;
  warning?: ConnectionImportHttpWarningModel;
  onAcceptImportHttpWarning(candidate: ImportCandidate): Promise<void>;
}

export function ConnectionImportHttpWarning({
  candidate,
  warning,
  onAcceptImportHttpWarning,
}: ConnectionImportHttpWarningProps): ReactElement | null {
  if (!candidate || !warning) {
    return null;
  }

  return (
    <ConnectionImportWarningMessage className="connection-import-warning">
      <span>{warning.message}</span>
      <dl className="result-summary">
        <dt>Endpoint</dt>
        <dd>{warning.endpointPreview}</dd>
      </dl>
      <Button
        aria-label={warning.acceptAriaLabel}
        disabled={warning.acceptDisabled}
        onClick={() => void onAcceptImportHttpWarning(candidate)}
        type="button"
        variant="outline"
      >
        <ShieldAlert data-icon="inline-start" />
        {warning.acceptLabel}
      </Button>
    </ConnectionImportWarningMessage>
  );
}
