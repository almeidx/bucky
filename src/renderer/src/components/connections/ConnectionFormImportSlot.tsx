import type { ReactElement } from "react";
import { ConnectionImportSection } from "./ConnectionImportSection.js";
import type { ConnectionFormProps } from "./connectionFormTypes.js";

type ConnectionFormImportSlotProps = Pick<
  ConnectionFormProps,
  | "connection"
  | "importAvailable"
  | "importCandidates"
  | "importError"
  | "importHttpWarningCandidate"
  | "importPlaintextCandidate"
  | "importLoading"
  | "importUnavailableMessage"
  | "importingCandidateId"
  | "onAcceptImportHttpWarning"
  | "onAcceptImportPlaintextWarning"
  | "onImportCandidate"
  | "onLoadImports"
> & { disabled: boolean };

export function ConnectionFormImportSlot({
  connection,
  disabled,
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importPlaintextCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
  onAcceptImportHttpWarning,
  onAcceptImportPlaintextWarning,
  onImportCandidate,
  onLoadImports,
}: ConnectionFormImportSlotProps): ReactElement | null {
  return connection ? null : (
    <ConnectionImportSection
      disabled={disabled}
      importAvailable={importAvailable}
      importCandidates={importCandidates}
      importError={importError}
      importHttpWarningCandidate={importHttpWarningCandidate}
      importPlaintextCandidate={importPlaintextCandidate}
      importLoading={importLoading}
      importUnavailableMessage={importUnavailableMessage}
      importingCandidateId={importingCandidateId}
      onAcceptImportHttpWarning={onAcceptImportHttpWarning}
      onAcceptImportPlaintextWarning={onAcceptImportPlaintextWarning}
      onImportCandidate={onImportCandidate}
      onLoadImports={onLoadImports}
    />
  );
}
