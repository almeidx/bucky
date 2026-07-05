import type { ImportCandidate } from "../../../../shared/types.js";
import { redactedEndpointPreview } from "./connectionHelpers.js";

export interface ConnectionImportHttpWarningModel {
  acceptAriaLabel: string;
  acceptDisabled: boolean;
  acceptLabel: string;
  endpointPreview: string;
  message: string;
}

export function buildConnectionImportHttpWarningModel(
  candidate: ImportCandidate | undefined,
  importingCandidateId: string | undefined,
): ConnectionImportHttpWarningModel | undefined {
  if (!candidate) {
    return undefined;
  }

  return {
    acceptAriaLabel: "Accept HTTP import warning",
    acceptDisabled: importingCandidateId === candidate.id,
    acceptLabel: "Accept and Import",
    endpointPreview: redactedEndpointPreview(candidate.endpoint),
    message: `${candidate.displayName} uses an unencrypted HTTP endpoint. Imported credentials may be sent without TLS when this connection is used.`,
  };
}
