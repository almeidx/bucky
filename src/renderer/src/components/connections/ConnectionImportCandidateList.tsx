import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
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
        <Button
          aria-label={candidate.ariaLabel}
          className="min-w-0"
          disabled={candidate.disabled}
          key={candidate.id}
          onClick={() => onImportCandidate(candidate.id)}
          type="button"
          variant="outline"
        >
          {candidate.title}
          <small>{candidate.subtitle}</small>
        </Button>
      ))}
    </div>
  );
}
