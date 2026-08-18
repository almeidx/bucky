import type { ReactElement } from "react";
import type { ImportCandidate } from "../../../../shared/types.js";
import { FieldDescription, FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionImportPanel } from "./ConnectionImportPanel.js";
import { buildConnectionImportSectionModel } from "./connectionImportSectionModel.js";

interface ConnectionImportSectionProps {
  disabled?: boolean;
  importAvailable: boolean;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importPlaintextCandidate?: ImportCandidate;
  importLoading: boolean;
  importUnavailableMessage: string;
  importingCandidateId?: string;
  onAcceptImportHttpWarning(candidate: ImportCandidate): Promise<void>;
  onAcceptImportPlaintextWarning(candidate: ImportCandidate): Promise<void>;
  onImportCandidate(candidate: ImportCandidate): Promise<void>;
  onLoadImports(): Promise<void>;
}

export function ConnectionImportSection({
  disabled = false,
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
}: ConnectionImportSectionProps): ReactElement {
  const model = buildConnectionImportSectionModel({
    importAvailable,
    importCandidates,
    importError,
    importHttpWarningCandidate,
    importLoading,
    importUnavailableMessage,
    importingCandidateId,
  });
  const candidateById = new Map(importCandidates?.map((candidate) => [candidate.id, candidate]));

  return (
    <FieldSet disabled={disabled}>
      <FieldLegend>Import</FieldLegend>
      <FieldDescription>From AWS CLI or rclone profiles.</FieldDescription>
      <ConnectionImportPanel
        importAvailable={importAvailable}
        importHttpWarningCandidate={importHttpWarningCandidate}
        importPlaintextCandidate={importPlaintextCandidate}
        importingCandidateId={importingCandidateId}
        model={model}
        onAcceptImportHttpWarning={onAcceptImportHttpWarning}
        onAcceptImportPlaintextWarning={onAcceptImportPlaintextWarning}
        onImportCandidate={(candidateId) => {
          const source = candidateById.get(candidateId);
          if (source) {
            void onImportCandidate(source);
          }
        }}
        onLoadImports={onLoadImports}
      />
    </FieldSet>
  );
}
