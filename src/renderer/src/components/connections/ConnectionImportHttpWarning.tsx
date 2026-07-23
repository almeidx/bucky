import { ShieldAlert } from "lucide-react";
import type { ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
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
    <ConnectionImportWarningMessage>
      <span>{warning.message}</span>
      <DescriptionList items={[{ label: "Endpoint", value: warning.endpointPreview }]} />
      <Button
        aria-label={warning.acceptAriaLabel}
        className="justify-self-start"
        disabled={warning.acceptDisabled}
        onClick={() => void onAcceptImportHttpWarning(candidate)}
        type="button"
        variant="outline"
      >
        {warning.acceptPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <ShieldAlert data-icon="inline-start" />
        )}
        {warning.acceptLabel}
      </Button>
    </ConnectionImportWarningMessage>
  );
}
