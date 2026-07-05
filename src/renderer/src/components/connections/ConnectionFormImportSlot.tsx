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
  | "importLoading"
  | "importUnavailableMessage"
  | "importingCandidateId"
  | "onAcceptImportHttpWarning"
  | "onImportCandidate"
  | "onLoadImports"
>;

export function ConnectionFormImportSlot({
  connection,
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
  onAcceptImportHttpWarning,
  onImportCandidate,
  onLoadImports,
}: ConnectionFormImportSlotProps): ReactElement | null {
  return connection ? null : (
    <ConnectionImportSection
      importAvailable={importAvailable}
      importCandidates={importCandidates}
      importError={importError}
      importHttpWarningCandidate={importHttpWarningCandidate}
      importLoading={importLoading}
      importUnavailableMessage={importUnavailableMessage}
      importingCandidateId={importingCandidateId}
      onAcceptImportHttpWarning={onAcceptImportHttpWarning}
      onImportCandidate={onImportCandidate}
      onLoadImports={onLoadImports}
    />
  );
}
