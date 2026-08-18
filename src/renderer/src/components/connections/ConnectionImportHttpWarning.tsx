import { ShieldAlert } from "lucide-react";
import type { ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import type { ImportCandidate } from "../../../../shared/types.js";
import type { ConnectionImportHttpWarningModel } from "./connectionImportSectionModel.js";

interface ConnectionImportHttpWarningProps {
  candidate?: ImportCandidate;
  warning?: ConnectionImportHttpWarningModel;
}

export function ConnectionImportHttpWarning({
  candidate,
  warning,
}: ConnectionImportHttpWarningProps): ReactElement | null {
  if (!candidate || !warning) {
    return null;
  }

  return (
    <Alert id="connection-import-http-warning">
      <ShieldAlert aria-hidden="true" />
      <AlertTitle>Unencrypted HTTP connection</AlertTitle>
      <AlertDescription className="grid gap-2">
        <span>{warning.message}</span>
        <DescriptionList items={[{ label: "Endpoint", value: warning.endpointPreview }]} />
      </AlertDescription>
    </Alert>
  );
}
