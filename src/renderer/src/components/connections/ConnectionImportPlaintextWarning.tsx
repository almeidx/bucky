import { ShieldAlert } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import type { ImportCandidate } from "../../../../shared/types.js";
import { ConnectionImportWarningMessage } from "./ConnectionImportWarningMessage.js";

interface ConnectionImportPlaintextWarningProps {
  candidate?: ImportCandidate;
  importingCandidateId?: string;
  onAcceptImportPlaintextWarning(candidate: ImportCandidate): Promise<void>;
}

export function ConnectionImportPlaintextWarning({
  candidate,
  importingCandidateId,
  onAcceptImportPlaintextWarning,
}: ConnectionImportPlaintextWarningProps): ReactElement | null {
  if (!candidate) {
    return null;
  }
  const accepting = importingCandidateId === candidate.id;
  return (
    <ConnectionImportWarningMessage>
      <span>
        {candidate.displayName} credentials cannot be stored in the OS keyring. Importing stores
        them in the plaintext config file.
      </span>
      <Button
        aria-label="Accept plaintext import warning"
        className="justify-self-start"
        disabled={accepting}
        onClick={() => void onAcceptImportPlaintextWarning(candidate)}
        type="button"
      >
        {accepting ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <ShieldAlert data-icon="inline-start" />
        )}
        {accepting ? "Importing" : "Accept and Import"}
      </Button>
    </ConnectionImportWarningMessage>
  );
}
