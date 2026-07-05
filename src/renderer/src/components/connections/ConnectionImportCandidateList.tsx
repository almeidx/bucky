import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
import type { ConnectionImportCandidateRowModel } from "./connectionImportSectionModel.js";

interface ConnectionImportCandidateListProps {
  rows: readonly ConnectionImportCandidateRowModel[];
  onImportCandidate(candidateId: string): void;
}

export function ConnectionImportCandidateList({
  rows,
  onImportCandidate,
}: ConnectionImportCandidateListProps): ReactElement | null {
  if (rows.length === 0) {
    return null;
  }

  return (
    <div className="import-list connection-import-list">
      {rows.map((candidate) => (
        <AppButton
          aria-label={candidate.ariaLabel}
          disabled={candidate.disabled}
          key={candidate.id}
          onClick={() => onImportCandidate(candidate.id)}
          type="button"
        >
          {candidate.title}
          <small>{candidate.subtitle}</small>
        </AppButton>
      ))}
    </div>
  );
}
