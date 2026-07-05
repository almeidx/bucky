import type { ImportCandidate } from "../../../../shared/types.js";

export interface ConnectionImportSectionModelOptions {
  importAvailable: boolean;
  importCandidates?: readonly ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importLoading: boolean;
  importUnavailableMessage: string;
  importingCandidateId?: string;
}
