import type { ImportCandidate } from "../../../../shared/types.js";

export interface ConnectionImportCandidateRowModel {
  ariaLabel: string;
  disabled: boolean;
  id: string;
  subtitle: string;
  title: string;
}

export function buildConnectionImportCandidateRows(
  candidates: readonly ImportCandidate[] | undefined,
  importingCandidateId: string | undefined,
): ConnectionImportCandidateRowModel[] {
  return (
    candidates?.map((candidate) =>
      connectionImportCandidateRowModel(candidate, importingCandidateId),
    ) ?? []
  );
}

function connectionImportCandidateRowModel(
  candidate: ImportCandidate,
  importingCandidateId: string | undefined,
): ConnectionImportCandidateRowModel {
  return {
    ariaLabel: `Import ${candidate.displayName}`,
    disabled: importingCandidateId === candidate.id,
    id: candidate.id,
    subtitle: candidate.maskedAccessKeyId ?? candidate.source,
    title: candidate.displayName,
  };
}
