import type { ReactElement } from "react";
import type { ImportCandidate } from "../../../../shared/types.js";
import { Empty, EmptyHeader, EmptyTitle } from "#components/ui/empty";
import { ConnectionImportCandidateList } from "./ConnectionImportCandidateList.js";
import { ConnectionImportHttpWarning } from "./ConnectionImportHttpWarning.js";
import { ConnectionImportPlaintextWarning } from "./ConnectionImportPlaintextWarning.js";
import { ConnectionImportScanButton } from "./ConnectionImportScanButton.js";
import { ConnectionImportWarningMessage } from "./ConnectionImportWarningMessage.js";
import type { ConnectionImportSectionModel } from "./connectionImportSectionModel.js";

interface ConnectionImportPanelProps {
  importAvailable: boolean;
  importHttpWarningCandidate?: ImportCandidate;
  importPlaintextCandidate?: ImportCandidate;
  importingCandidateId?: string;
  model: ConnectionImportSectionModel;
  onAcceptImportHttpWarning(candidate: ImportCandidate): Promise<void>;
  onAcceptImportPlaintextWarning(candidate: ImportCandidate): Promise<void>;
  onImportCandidate(candidateId: string): void;
  onLoadImports(): Promise<void>;
}

export function ConnectionImportPanel({
  importAvailable,
  importHttpWarningCandidate,
  importPlaintextCandidate,
  importingCandidateId,
  model,
  onAcceptImportHttpWarning,
  onAcceptImportPlaintextWarning,
  onImportCandidate,
  onLoadImports,
}: ConnectionImportPanelProps): ReactElement {
  return (
    <div className="flex flex-col gap-2.5">
      <ConnectionImportScanButton
        importAvailable={importAvailable}
        scanButton={model.scanButton}
        onLoadImports={onLoadImports}
      />
      {model.unavailableWarning && (
        <ConnectionImportWarningMessage>{model.unavailableWarning}</ConnectionImportWarningMessage>
      )}
      {model.errorMessage && (
        <ConnectionImportWarningMessage>{model.errorMessage}</ConnectionImportWarningMessage>
      )}
      {model.emptyMessage && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{model.emptyMessage}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      <ConnectionImportCandidateList
        rows={model.candidateRows}
        onImportCandidate={onImportCandidate}
      />
      <ConnectionImportHttpWarning
        candidate={importHttpWarningCandidate}
        warning={model.httpWarning}
        onAcceptImportHttpWarning={onAcceptImportHttpWarning}
      />
      <ConnectionImportPlaintextWarning
        candidate={importPlaintextCandidate}
        importingCandidateId={importingCandidateId}
        onAcceptImportPlaintextWarning={onAcceptImportPlaintextWarning}
      />
    </div>
  );
}
