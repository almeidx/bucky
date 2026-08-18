import { ShieldAlert } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import type { ImportCandidate } from "../../../../shared/types.js";

interface ConnectionImportPlaintextWarningProps {
  candidate?: ImportCandidate;
}

export function ConnectionImportPlaintextWarning({
  candidate,
}: ConnectionImportPlaintextWarningProps): ReactElement | null {
  if (!candidate) {
    return null;
  }
  return (
    <Alert id="connection-import-plaintext-warning">
      <ShieldAlert aria-hidden="true" />
      <AlertTitle>Plaintext credential storage</AlertTitle>
      <AlertDescription>
        {candidate.displayName} credentials cannot be stored in the OS keyring. Importing stores
        them in the plaintext config file.
      </AlertDescription>
    </Alert>
  );
}
